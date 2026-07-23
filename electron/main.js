const { app, BrowserWindow, ipcMain, dialog, shell, Menu, nativeTheme } = require('electron')
const path = require('path')
const fs = require('fs')
const { Storage } = require('./storage')
const { Logger } = require('./logger')
const license = require('./license')
const updater = require('./updater')
const { scanFromScanner } = require('./scanner')

let win = null
let storage = null
let logger = null

const DEFAULT_SETTINGS = {
  theme: 'dark',
  languages: 'eng+hin',
  psm: '3',
  workers: 0, // 0 = auto
  autosave: true,
  autosaveInterval: 30,
  autoUpdate: true,
  spellcheck: true,
  preprocess: { grayscale: true, noise: false, deskew: true, autocrop: false, enhance: false, threshold: false, brightness: 0, contrast: 0 }
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus() }
  })
}

function getSettings() {
  return { ...DEFAULT_SETTINGS, ...storage.get('settings', {}) }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    backgroundColor: '#0b1020',
    title: 'OCR Master Pro',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: true
    }
  })

  try {
    win.webContents.session.setSpellCheckerLanguages(['en-US'])
  } catch {}

  // Native spell-check suggestions on right-click in editable fields.
  win.webContents.on('context-menu', (event, params) => {
    const template = []
    for (const s of params.dictionarySuggestions.slice(0, 6)) {
      template.push({ label: s, click: () => win.webContents.replaceMisspelling(s) })
    }
    if (params.misspelledWord) {
      template.push({ label: 'Add to dictionary', click: () => win.webContents.session.addWordToSpellCheckerDictionary(params.misspelledWord) })
      template.push({ type: 'separator' })
    }
    if (params.isEditable) {
      template.push({ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' })
    } else if (params.selectionText) {
      template.push({ role: 'copy' })
    }
    if (template.length) Menu.buildFromTemplate(template).popup()
  })

  win.once('ready-to-show', () => win.show())

  const devUrl = process.env.VITE_DEV_SERVER_URL
  if (devUrl) {
    win.loadURL(devUrl)
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }
  win.on('closed', () => { win = null })
}

app.whenReady().then(() => {
  logger = new Logger(path.join(app.getPath('userData'), 'logs'))
  storage = new Storage(app.getPath('userData'), logger)
  Menu.setApplicationMenu(null)
  createWindow()
  updater.initUpdater(win, logger, getSettings)

  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })

process.on('uncaughtException', (e) => {
  if (logger) logger.error('main', 'Uncaught exception', e.stack || e.message)
})

// ---------- helpers ----------
const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'bmp', 'webp', 'tif', 'tiff', 'gif']

function readAsPayload(filePath) {
  const data = fs.readFileSync(filePath)
  return { name: path.basename(filePath), path: filePath, data }
}

// ---------- IPC: files ----------
ipcMain.handle('dialog:openFiles', async (_e, kind) => {
  const filters = kind === 'pdf'
    ? [{ name: 'PDF documents', extensions: ['pdf'] }]
    : kind === 'image'
      ? [{ name: 'Images', extensions: IMAGE_EXTS }]
      : [{ name: 'Images & PDFs', extensions: [...IMAGE_EXTS, 'pdf'] }]
  const res = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters })
  if (res.canceled) return []
  try {
    return res.filePaths.map(readAsPayload)
  } catch (e) {
    logger.error('files', 'Failed reading selected files', e.message)
    return []
  }
})

ipcMain.handle('fs:readPath', async (_e, filePath) => {
  try {
    const st = fs.statSync(filePath)
    if (!st.isFile() || st.size > 300 * 1024 * 1024) return null
    return readAsPayload(filePath)
  } catch (e) {
    logger.error('files', 'Failed reading dropped file', e.message)
    return null
  }
})

ipcMain.handle('dialog:saveFile', async (_e, { defaultName, filterName, extensions, data }) => {
  const res = await dialog.showSaveDialog(win, {
    defaultPath: defaultName,
    filters: [{ name: filterName, extensions }]
  })
  if (res.canceled || !res.filePath) return { ok: false, canceled: true }
  try {
    fs.writeFileSync(res.filePath, Buffer.from(data))
    return { ok: true, path: res.filePath }
  } catch (e) {
    logger.error('export', 'Failed writing file', e.message)
    return { ok: false, error: e.message }
  }
})

ipcMain.handle('dialog:chooseDir', async () => {
  const res = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] })
  return res.canceled ? null : res.filePaths[0]
})

ipcMain.handle('fs:writeIn', async (_e, { dir, name, data }) => {
  try {
    const safe = name.replace(/[\\/:*?"<>|]/g, '_')
    const full = path.join(dir, safe)
    fs.writeFileSync(full, Buffer.from(data))
    return { ok: true, path: full }
  } catch (e) {
    logger.error('export', 'Batch write failed', e.message)
    return { ok: false, error: e.message }
  }
})

ipcMain.handle('shell:showItem', (_e, p) => { try { shell.showItemInFolder(p) } catch {} })

// ---------- IPC: settings / history / recent / autosave ----------
ipcMain.handle('settings:get', () => getSettings())
ipcMain.handle('settings:set', (_e, s) => {
  storage.set('settings', { ...getSettings(), ...s })
  try { nativeTheme.themeSource = getSettings().theme === 'light' ? 'light' : 'dark' } catch {}
  return getSettings()
})

ipcMain.handle('history:list', () => storage.get('history', []))
ipcMain.handle('history:add', (_e, entry) => {
  const list = storage.get('history', [])
  list.unshift({ ...entry, ts: Date.now() })
  storage.set('history', list.slice(0, 200))
  return true
})
ipcMain.handle('history:clear', () => { storage.set('history', []); return true })

ipcMain.handle('recent:list', () => storage.get('recent', []))
ipcMain.handle('recent:add', (_e, item) => {
  let list = storage.get('recent', []).filter((r) => r.path !== item.path)
  list.unshift({ ...item, ts: Date.now() })
  storage.set('recent', list.slice(0, 20))
  return true
})

ipcMain.handle('autosave:write', (_e, payload) => {
  try {
    fs.writeFileSync(path.join(app.getPath('userData'), 'autosave.json'), JSON.stringify(payload))
    return true
  } catch (e) {
    logger.error('autosave', 'Autosave failed', e.message)
    return false
  }
})
ipcMain.handle('autosave:read', () => {
  try {
    return JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'autosave.json'), 'utf8'))
  } catch { return null }
})

// ---------- IPC: license ----------
ipcMain.handle('license:status', () => license.getStatus(storage))
ipcMain.handle('license:activate', (_e, key) => license.activate(storage, key))
ipcMain.handle('license:deactivate', () => license.deactivate(storage))

// ---------- IPC: logs ----------
ipcMain.handle('logs:error', (_e, { message, detail }) => { logger.error('renderer', message, detail); return true })
ipcMain.handle('logs:open', () => { shell.openPath(path.join(app.getPath('userData'), 'logs')); return true })

// ---------- IPC: updates / scanner / app ----------
ipcMain.handle('updates:check', () => updater.checkForUpdates(logger))
ipcMain.handle('updates:install', () => { updater.quitAndInstall(); return true })
ipcMain.handle('scanner:scan', () => scanFromScanner(logger))
ipcMain.handle('app:info', () => ({
  version: app.getVersion(),
  platform: process.platform,
  userData: app.getPath('userData')
}))
