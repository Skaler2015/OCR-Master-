const fs = require('fs')
const path = require('path')

const MAX_LOG_BYTES = 1024 * 1024

class Logger {
  constructor(dir) {
    this.dir = dir
    this.file = path.join(dir, 'error.log')
    try { fs.mkdirSync(dir, { recursive: true }) } catch {}
  }

  rotate() {
    try {
      const st = fs.statSync(this.file)
      if (st.size > MAX_LOG_BYTES) {
        fs.renameSync(this.file, path.join(this.dir, 'error.old.log'))
      }
    } catch {}
  }

  write(level, source, message, detail) {
    this.rotate()
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      level,
      source,
      message: String(message),
      detail: detail ? String(detail).slice(0, 4000) : undefined
    })
    try { fs.appendFileSync(this.file, line + '\n') } catch {}
  }

  error(source, message, detail) { this.write('error', source, message, detail) }
  info(source, message, detail) { this.write('info', source, message, detail) }
}

module.exports = { Logger }
