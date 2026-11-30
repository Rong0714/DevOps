
// Contains Important Functions being tested

const { randomBytes, scryptSync, timingSafeEqual } = require('node:crypto');

// 10 MB limit
const MAX_MP3_BYTES = 10 * 1024 * 1024;

// Debug logs only print when DEBUG is set (e.g. DEBUG=1 npm run dev), so test output stays clean.
const DEBUG = Boolean(process.env.DEBUG);

// Store a salted password hash instead of the plaintext password.
function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`;
}

// Check a password against a stored "salt:hash" string; returns true only on a match.
function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const [salt, hexHash, extra] = storedHash.split(':');
  // The salt must be 32 hex characters (16 bytes) and the hash must be 64 hex characters (32 bytes).
  if (extra || !/^[a-f0-9]{32}$/.test(salt || '') || !/^[a-f0-9]{64}$/.test(hexHash || '')) {
    return false;
  }
  const expected = Buffer.from(hexHash, 'hex');
  const supplied = scryptSync(password, salt, 32);
  return timingSafeEqual(supplied, expected);
}

// Return true if the username matches the account and the password is correct.
function authenticate(username, password, account) {
  return username === account.username && verifyPassword(password, account.passwordHash);
}

// Keep only the filename, not folder names like ../../private/.
function safeMp3Name(originalName) {
  if (typeof originalName !== 'string') return null;
  // Convert backslashes to forward slashes for Windows paths, then take the last segment.
  const baseName = originalName.replaceAll('\\', '/').split('/').pop();
  // disallow non-MP3 files and empty names. The filename stem is limited to 72 characters and sanitized to only allow alphanumeric characters, dots, underscores, and hyphens.
  if (!/\.mp3$/i.test(baseName || '')) return null;
  const stem = baseName.slice(0, -4)
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 72);
  const safeName = stem ? `${stem}.mp3` : null;
  if (DEBUG && safeName !== originalName) console.log(`[logic] filename cleaned: "${originalName}" -> "${safeName}"`);
  return safeName;
}

// A basic file-signature check (not a complete MP3 decoder or malware scanner).
function hasMp3Signature(data) {
  if (!Buffer.isBuffer(data) || data.length < 3) return false;
  if (data.subarray(0, 3).toString('ascii') === 'ID3') return true;
  // Check for a frame header: 0xffExxxxx where x is not all 1s or all 0s.
  const valid = data.length >= 4
    && data[0] === 0xff
    && (data[1] & 0xe0) === 0xe0
    && (data[1] & 0x18) !== 0x08
    && (data[1] & 0x06) !== 0
    && (data[2] & 0xf0) !== 0xf0;
  if (DEBUG && !valid) console.log(`[logic] no MP3 signature, first bytes: ${data.subarray(0, 4).toString('hex')}`);
  return valid;
}

// Run all upload checks (name, size, MP3 signature); returns { ok, fileName } or { ok: false, error }.
function validateUpload(originalName, data) {
  const fileName = safeMp3Name(originalName);
  if (!fileName) return { ok: false, error: 'Only .mp3 filenames are allowed.' };
  if (!Buffer.isBuffer(data) || data.length === 0) {
    return { ok: false, error: 'The file is empty.' };
  }
  if (data.length > MAX_MP3_BYTES) {
    return { ok: false, error: 'MP3s must be 10 MB or smaller.' };
  }
  if (!hasMp3Signature(data)) {
    return { ok: false, error: 'This file does not look like an MP3.' };
  }
  return { ok: true, fileName };
}

module.exports = {
  MAX_MP3_BYTES, hashPassword, verifyPassword, authenticate,
  safeMp3Name, hasMp3Signature, validateUpload
};
