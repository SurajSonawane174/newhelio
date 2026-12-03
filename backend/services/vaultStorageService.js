const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey =
  process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const masterKeyHex = process.env.VAULT_MASTER_KEY;

if (!supabaseUrl) throw new Error('Missing SUPABASE_URL in .env');
if (!supabaseKey) {
  throw new Error('Missing SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) in .env');
}
if (!masterKeyHex || masterKeyHex.length !== 64) {
  throw new Error('Missing or invalid VAULT_MASTER_KEY (must be 64 hex chars)');
}

const supabase = createClient(supabaseUrl, supabaseKey);
const BUCKET = 'heliocoder-vault';
const MASTER_KEY = Buffer.from(masterKeyHex, 'hex');

exports.encryptAndUpload = async (fileBuffer) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', MASTER_KEY, iv);

  const encryptedBuffer = Buffer.concat([
    cipher.update(fileBuffer),
    cipher.final()
  ]);
  const authTag = cipher.getAuthTag();

  const supabasePath = `vault/${crypto.randomUUID()}.enc`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(supabasePath, encryptedBuffer, {
      contentType: 'application/octet-stream',
      upsert: false
    });

  if (error) throw new Error(`Supabase upload failed: ${error.message}`);

  return {
    supabasePath,
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex')
  };
};

exports.downloadAndDecrypt = async (supabasePath, ivHex, authTagHex) => {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .download(supabasePath);

  if (error) throw new Error(`Supabase download failed: ${error.message}`);

  const encryptedBuffer = Buffer.from(await data.arrayBuffer());
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    MASTER_KEY,
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));

  return Buffer.concat([
    decipher.update(encryptedBuffer),
    decipher.final()
  ]);
};

exports.deleteFromSupabase = async (supabasePath) => {
  const { error } = await supabase.storage.from(BUCKET).remove([supabasePath]);
  if (error) throw new Error(`Supabase delete failed: ${error.message}`);
};