// Automatic updates via electron-updater (generic provider, see electron-builder.yml).
// Everything is wrapped so a fully-offline machine never sees an error dialog —
// update checks silently no-op when the feed is unreachable.
let autoUpdater = null

function initUpdater(win, logger, settingsProvider) {
  try {
    autoUpdater = require('electron-updater').autoUpdater
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.logger = null

    const send = (channel, payload) => {
      try { if (win && !win.isDestroyed()) win.webContents.send(channel, payload) } catch {}
    }
    autoUpdater.on('update-available', (info) => send('updates:event', { type: 'available', version: info.version }))
    autoUpdater.on('update-not-available', () => send('updates:event', { type: 'none' }))
    autoUpdater.on('download-progress', (p) => send('updates:event', { type: 'progress', percent: Math.round(p.percent) }))
    autoUpdater.on('update-downloaded', (info) => send('updates:event', { type: 'ready', version: info.version }))
    autoUpdater.on('error', (e) => {
      logger.info('updater', 'Update check failed (likely offline)', e.message)
      send('updates:event', { type: 'error', message: 'Update server not reachable.' })
    })

    // Periodic background check if the user enabled auto-updates.
    setInterval(() => {
      const s = settingsProvider()
      if (s && s.autoUpdate) checkForUpdates(logger)
    }, 6 * 60 * 60 * 1000)
  } catch (e) {
    logger.info('updater', 'electron-updater unavailable', e.message)
  }
}

async function checkForUpdates(logger) {
  if (!autoUpdater) return { ok: false, error: 'Updater not available in dev mode.' }
  try {
    await autoUpdater.checkForUpdates()
    return { ok: true }
  } catch (e) {
    logger.info('updater', 'Manual update check failed', e.message)
    return { ok: false, error: 'Could not reach the update server.' }
  }
}

function quitAndInstall() {
  try { if (autoUpdater) autoUpdater.quitAndInstall() } catch {}
}

module.exports = { initUpdater, checkForUpdates, quitAndInstall }
