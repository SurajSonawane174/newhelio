const mongoose = require('mongoose');

const vaultDocumentSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  folder: { type: String, required: true, default: 'General', trim: true },
  summary: { type: String, default: '' },
  tags: [{ type: String, trim: true }],
  originalName: { type: String, required: true },
  mimeType: { type: String, required: true },
  fileSize: { type: Number, required: true },
  supabasePath: { type: String, required: true, unique: true },
  iv: { type: String, required: true },
  authTag: { type: String, required: true },
  aiScanned: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model('VaultDocument', vaultDocumentSchema);