const express = require('express');
const multer = require('multer');
const router = express.Router();

const verifyAdmin = require('../middleware/verifyAdmin');
const geminiService = require('../services/geminiService');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 } // 10 MB limit
});

// Admin-only: Auto-fill metadata before AES-256 encryption
router.post('/admin/vault/analyze', verifyAdmin, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'File is required' });
    const meta = await geminiService.extractVaultMetadata(
      req.file.buffer,
      req.file.mimetype,
      req.file.originalname
    );
    res.json(meta);
  } catch (err) {
    res.status(429).json({ error: 'Gemini analysis failed or rate limit hit', details: err.message });
  }
});

// Admin-only: Website + DMS suggestions
router.post('/admin/suggestions', verifyAdmin, async (req, res) => {
  try {
    const suggestions = await geminiService.generateSiteAndVaultSuggestions(req.body);
    res.json(suggestions);
  } catch (err) {
    res.status(429).json({ error: 'Failed to generate suggestions', details: err.message });
  }
});

// Public: Portfolio chat widget
router.post('/chat', async (req, res) => {
  try {
    const { question, publicPortfolioData } = req.body;
    if (!question) return res.status(400).json({ error: 'Question is required' });
    const reply = await geminiService.chatWithPortfolioAI(question, publicPortfolioData);
    res.json({ reply });
  } catch (err) {
    res.status(429).json({ error: 'AI assistant busy, try again shortly', details: err.message });
  }
});

module.exports = router;