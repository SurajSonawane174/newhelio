const mongoose = require('mongoose');

const vaultFolderSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true },
  isDefault: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model('VaultFolder', vaultFolderSchema);