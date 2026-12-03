const express = require('express');
const multer = require('multer');
const router = express.Router();

const ensureAdmin = require('../middleware/ensureAdmin');
const VaultDocument = require('../models/VaultDocument');
const VaultFolder = require('../models/VaultFolder');
const vaultStorage = require('../services/vaultStorageService');
const geminiService = require('../services/geminiService');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 } // 15 MB
});

const DEFAULT_FOLDERS = [
  'Academics',
  'Internships',
  'Resumes',
  'Identity',
  'Certificates',
  'General'
];

async function ensureDefaultFolders() {
  const count = await VaultFolder.countDocuments();
  if (count === 0) {
    await VaultFolder.insertMany(
      DEFAULT_FOLDERS.map((name) => ({ name, isDefault: true }))
    );
  }
}

/* -------------------- Folders -------------------- */

router.get('/folders', ensureAdmin, async (req, res) => {
  try {
    await ensureDefaultFolders();
    const folders = await VaultFolder.find().sort({ isDefault: -1, name: 1 });
    res.json(folders);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load folders', error: err.message });
  }
});

router.post('/folders', ensureAdmin, async (req, res) => {
  try {
    const name = (req.body.name || '').trim();
    if (!name) return res.status(400).json({ message: 'Folder name is required' });

    const existing = await VaultFolder.findOne({ name: new RegExp(`^${name}$`, 'i') });
    if (existing) return res.status(409).json({ message: 'Folder already exists' });

    const folder = await VaultFolder.create({ name, isDefault: false });
    res.status(201).json(folder);
  } catch (err) {
    res.status(500).json({ message: 'Could not create folder', error: err.message });
  }
});

router.delete('/folders/:id', ensureAdmin, async (req, res) => {
  try {
    const folder = await VaultFolder.findById(req.params.id);
    if (!folder) return res.status(404).json({ message: 'Folder not found' });

    await VaultDocument.updateMany({ folder: folder.name }, { $set: { folder: 'General' } });
    await folder.deleteOne();
    res.json({ message: `Deleted folder "${folder.name}" and moved documents to General` });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete folder', error: err.message });
  }
});

/* -------------------- Vault Documents -------------------- */

router.get('/vault', ensureAdmin, async (req, res) => {
  try {
    const docs = await VaultDocument.find().sort({ createdAt: -1 });
    res.json(docs);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load vault documents', error: err.message });
  }
});

router.post('/vault/upload', ensureAdmin, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });

    await ensureDefaultFolders();
    const folders = await VaultFolder.find().select('name');
    const folderNames = folders.map((f) => f.name);

    const skipAi = req.body.skipAi === 'true';
    const userChosenFolder = (req.body.folder || '').trim();

    let meta = {
      title: (req.body.title || '').trim() || req.file.originalname,
      folder: userChosenFolder && userChosenFolder !== 'AUTO' ? userChosenFolder : 'General',
      summary: '',
      tags: req.body.tags
        ? req.body.tags.split(',').map((t) => t.trim()).filter(Boolean)
        : []
    };

    if (!skipAi) {
      try {
        const extracted = await geminiService.extractVaultMetadata(
          req.file.buffer,
          req.file.mimetype,
          req.file.originalname,
          folderNames
        );
        const matchedFolder =
          folderNames.find((f) => f.toLowerCase() === (extracted.folder || '').toLowerCase()) ||
          'General';

        meta = {
          title: (req.body.title || '').trim() || extracted.title || req.file.originalname,
          folder:
            userChosenFolder && userChosenFolder !== 'AUTO' ? userChosenFolder : matchedFolder,
          summary: extracted.summary || '',
          tags: meta.tags.length ? meta.tags : extracted.tags || []
        };
      } catch (aiErr) {
        console.warn('Gemini metadata scan skipped:', aiErr.message);
      }
    }

    const { supabasePath, iv, authTag } = await vaultStorage.encryptAndUpload(req.file.buffer);

    const doc = await VaultDocument.create({
      ...meta,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      supabasePath,
      iv,
      authTag,
      aiScanned: !skipAi
    });

    res.status(201).json(doc);
  } catch (err) {
    res.status(500).json({ message: 'Vault upload failed', error: err.message });
  }
});

router.get('/vault/:id/view', ensureAdmin, async (req, res) => {
  try {
    const doc = await VaultDocument.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Document not found' });

    const decryptedBuffer = await vaultStorage.downloadAndDecrypt(
      doc.supabasePath,
      doc.iv,
      doc.authTag
    );

    const disposition = req.query.download === 'true' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `${disposition}; filename="${doc.originalName}"`);
    res.send(decryptedBuffer);
  } catch (err) {
    res.status(500).json({ message: 'Decryption failed', error: err.message });
  }
});

router.delete('/vault/:id', ensureAdmin, async (req, res) => {
  try {
    const doc = await VaultDocument.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Document not found' });

    await vaultStorage.deleteFromSupabase(doc.supabasePath);
    await doc.deleteOne();
    res.json({ message: 'Document permanently deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Delete failed', error: err.message });
  }
});

/* -------------------- AI-Assisted Document Search -------------------- */

router.post('/vault/ai-search', ensureAdmin, async (req, res) => {
  try {
    const query = (req.body.query || '').trim();
    if (!query) return res.status(400).json({ message: 'Describe the document you are looking for' });

    const docs = await VaultDocument.find().select(
      'title folder summary tags originalName mimeType fileSize createdAt'
    );

    if (docs.length === 0) return res.json({ results: [] });

    const { matches } = await geminiService.searchVaultDocuments(query, docs);
    const docMap = new Map(docs.map((d) => [String(d._id), d]));

    const results = (matches || [])
      .map((m) => {
        const doc = docMap.get(m.id);
        return doc ? { document: doc, reason: m.reason } : null;
      })
      .filter(Boolean);

    res.json({ results });
  } catch (err) {
    res.status(503).json({ message: 'AI search temporarily unavailable', error: err.message });
  }
});

/* -------------------- Public Portfolio Chat -------------------- */

router.post('/ai/public-chat', async (req, res) => {
  try {
    const { question, publicContext } = req.body;
    if (!question) return res.status(400).json({ message: 'Question is required' });
    const reply = await geminiService.askPublicPortfolioAI(question, publicContext || {});
    res.json({ reply });
  } catch (err) {
    res.status(503).json({ message: 'Assistant busy, please retry shortly' });
  }
});

module.exports = router;