// Offline license activation + trial management.
//
// Key format:  OCRM-XXXXX-XXXXX-XXXXX-XXXXX  (Crockford base32, no I/L/O/U)
// The first 12 payload chars are a random seed; the last 8 are the first
// 8 chars of base32(HMAC-SHA256(secret, seed)). Keys are generated with
// `npm run keygen` and validated fully offline.
const crypto = require('crypto')

const SIGNING_SECRET = 'OCR-MASTER-PRO::7f3a1c9e5d2b8460a1f4::v1'
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const TRIAL_DAYS = 14

function b32(buf, len) {
  let out = ''
  for (let i = 0; out.length < len; i++) out += ALPHABET[buf[i % buf.length] % 32]
  return out
}

function normalize(key) {
  return String(key || '').toUpperCase().replace(/[^0-9A-Z]/g, '')
}

function validateKey(key) {
  const n = normalize(key)
  if (!n.startsWith('OCRM')) return false
  const payload = n.slice(4)
  if (payload.length !== 20) return false
  const seed = payload.slice(0, 12)
  const sig = payload.slice(12)
  const mac = crypto.createHmac('sha256', SIGNING_SECRET).update(seed).digest()
  return crypto.timingSafeEqual(Buffer.from(b32(mac, 8)), Buffer.from(sig))
}

function generateKey() {
  const seed = b32(crypto.randomBytes(12), 12)
  const mac = crypto.createHmac('sha256', SIGNING_SECRET).update(seed).digest()
  const payload = seed + b32(mac, 8)
  return 'OCRM-' + payload.match(/.{5}/g).join('-')
}

function getStatus(storage) {
  const key = storage.get('license.key', null)
  if (key && validateKey(key)) {
    return { mode: 'licensed', key: key.slice(0, 10) + '…', daysLeft: null, trialDays: TRIAL_DAYS }
  }
  let start = storage.get('trial.start', null)
  if (!start) {
    start = Date.now()
    storage.set('trial.start', start)
  }
  const used = Math.floor((Date.now() - start) / 86400000)
  const daysLeft = Math.max(0, TRIAL_DAYS - used)
  return { mode: daysLeft > 0 ? 'trial' : 'expired', key: null, daysLeft, trialDays: TRIAL_DAYS }
}

function activate(storage, key) {
  if (!validateKey(key)) return { ok: false, error: 'Invalid license key. Please check and try again.' }
  storage.set('license.key', String(key).trim())
  return { ok: true, status: getStatus(storage) }
}

function deactivate(storage) {
  storage.delete('license.key')
  return { ok: true, status: getStatus(storage) }
}

module.exports = { validateKey, generateKey, getStatus, activate, deactivate, TRIAL_DAYS }
