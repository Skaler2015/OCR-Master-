// Secure local storage: an AES-256-GCM encrypted JSON blob in userData.
// The key is derived from a per-machine fingerprint, so the file is not
// portable between machines and cannot be read by casually copying it.
const crypto = require('crypto')
const fs = require('fs')
const os = require('os')
const path = require('path')

function machineFingerprint() {
  const parts = [
    os.hostname(),
    (() => { try { return os.userInfo().username } catch { return 'user' } })(),
    process.env.PROCESSOR_IDENTIFIER || '',
    os.arch(),
    os.platform()
  ]
  return parts.join('|')
}

class Storage {
  constructor(userDataDir, logger) {
    this.file = path.join(userDataDir, 'secure-store.dat')
    this.logger = logger
    this.key = crypto.scryptSync(machineFingerprint(), 'ocr-master-pro.v1', 32)
    this.data = this._load()
  }

  _load() {
    try {
      const raw = fs.readFileSync(this.file)
      const iv = raw.subarray(0, 12)
      const tag = raw.subarray(12, 28)
      const enc = raw.subarray(28)
      const decipher = crypto.createDecipheriv('aes-256-gcm', this.key, iv)
      decipher.setAuthTag(tag)
      const json = Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8')
      return JSON.parse(json)
    } catch (e) {
      if (fs.existsSync(this.file) && this.logger) {
        this.logger.error('storage', 'Failed to read secure store, starting fresh', e.message)
      }
      return {}
    }
  }

  _save() {
    try {
      const iv = crypto.randomBytes(12)
      const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv)
      const enc = Buffer.concat([cipher.update(JSON.stringify(this.data), 'utf8'), cipher.final()])
      const tag = cipher.getAuthTag()
      fs.writeFileSync(this.file, Buffer.concat([iv, tag, enc]))
    } catch (e) {
      if (this.logger) this.logger.error('storage', 'Failed to write secure store', e.message)
    }
  }

  get(key, fallback) {
    return Object.prototype.hasOwnProperty.call(this.data, key) ? this.data[key] : fallback
  }

  set(key, value) {
    this.data[key] = value
    this._save()
  }

  delete(key) {
    delete this.data[key]
    this._save()
  }
}

module.exports = { Storage }
