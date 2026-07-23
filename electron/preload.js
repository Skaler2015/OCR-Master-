const { contextBridge, ipcRenderer, webUtils } = require('electron')

contextBridge.exposeInMainWorld('omp', {
  // files
  openFiles: (kind) => ipcRenderer.invoke('dialog:openFiles', kind),
  readPath: (p) => ipcRenderer.invoke('fs:readPath', p),
  pathForFile: (file) => { try { return webUtils.getPathForFile(file) } catch { return null } },
  saveFile: (opts) => ipcRenderer.invoke('dialog:saveFile', opts),
  chooseDir: () => ipcRenderer.invoke('dialog:chooseDir'),
  writeIn: (opts) => ipcRenderer.invoke('fs:writeIn', opts),
  showItem: (p) => ipcRenderer.invoke('shell:showItem', p),
  // settings & data
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (s) => ipcRenderer.invoke('settings:set', s),
  historyList: () => ipcRenderer.invoke('history:list'),
  historyAdd: (e) => ipcRenderer.invoke('history:add', e),
  historyClear: () => ipcRenderer.invoke('history:clear'),
  recentList: () => ipcRenderer.invoke('recent:list'),
  recentAdd: (i) => ipcRenderer.invoke('recent:add', i),
  autosaveWrite: (p) => ipcRenderer.invoke('autosave:write', p),
  autosaveRead: () => ipcRenderer.invoke('autosave:read'),
  // license
  licenseStatus: () => ipcRenderer.invoke('license:status'),
  licenseActivate: (key) => ipcRenderer.invoke('license:activate', key),
  licenseDeactivate: () => ipcRenderer.invoke('license:deactivate'),
  // logs / updates / scanner / app
  logError: (message, detail) => ipcRenderer.invoke('logs:error', { message, detail }),
  openLogs: () => ipcRenderer.invoke('logs:open'),
  checkUpdates: () => ipcRenderer.invoke('updates:check'),
  installUpdate: () => ipcRenderer.invoke('updates:install'),
  onUpdateEvent: (cb) => {
    const h = (_e, payload) => cb(payload)
    ipcRenderer.on('updates:event', h)
    return () => ipcRenderer.removeListener('updates:event', h)
  },
  scan: () => ipcRenderer.invoke('scanner:scan'),
  appInfo: () => ipcRenderer.invoke('app:info')
})
