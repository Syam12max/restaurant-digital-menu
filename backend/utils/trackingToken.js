const crypto = require('node:crypto');
const AppError = require('./AppError');

function getVersionedKey(version) {
  if (!/^V[1-9]\d*$/.test(version)) throw new AppError('Tracking token encryption is not configured', 503);
  const encoded = process.env[`TRACKING_TOKEN_ENCRYPTION_KEY_${version}`];
  if (!encoded) throw new AppError('Tracking token encryption is not configured', 503);
  let key;
  try {
    key = Buffer.from(encoded, 'base64');
  } catch {
    throw new AppError('Tracking token encryption is not configured', 503);
  }
  if (key.length !== 32 || key.toString('base64') !== encoded) {
    throw new AppError('Tracking token encryption is not configured', 503);
  }
  return key;
}

function activeVersion() {
  const version = process.env.TRACKING_TOKEN_ENCRYPTION_ACTIVE_VERSION;
  if (!version) throw new AppError('Tracking token encryption is not configured', 503);
  return version;
}

function createTrackingToken() {
  const token = crypto.randomBytes(32).toString('base64url');
  return {
    token,
    hash: crypto.createHash('sha256').update(token, 'utf8').digest('hex'),
    encrypted: encryptTrackingToken(token),
  };
}

function encryptTrackingToken(token) {
  const keyVersion = activeVersion();
  const key = getVersionedKey(keyVersion);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return {
    algorithm: 'aes-256-gcm',
    keyVersion,
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64'),
  };
}

function decryptTrackingToken(envelope) {
  if (!envelope || envelope.algorithm !== 'aes-256-gcm') {
    throw new AppError('Tracking token cannot be recovered', 503);
  }
  const key = getVersionedKey(envelope.keyVersion);
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(envelope.authTag, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new AppError('Tracking token cannot be recovered', 503);
  }
}

module.exports = { createTrackingToken, decryptTrackingToken };
