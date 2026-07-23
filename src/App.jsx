import React, { useEffect, useCallback, useState } from 'react'
import { useStore } from './store'
import Sidebar from './components/Sidebar'
import Dashboard from './components/Dashboard'
import Studio from './components/Studio'
import HistoryPanel from './components/HistoryPanel'
import SettingsPanel from './components/SettingsPanel'
import LicensePanel from './components/LicensePanel'
import StatusBar from './components/StatusBar'
import { UploadCloud } from 'lucide-react'

export default function App() {
  const route = useStore((s) => s.route)
  const theme = useStore((s) => s.settings.theme)
  const init = useStore((s) => s.init)
  const handleDroppedFiles = useStore((s) => s.handleDroppedFiles)
  const autosaveNow = useStore((s) => s.autosaveNow)
  const autosaveInterval = useStore((s) => s.settings.autosaveInterval)
  const toast = useStore((s) => s.toast)
  const updateInfo = useStore((s) => s.updateInfo)
  const [dragging, setDragging] = useState(false)

  useEffect(() => { init() }, [init])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    const t = setInterval(autosaveNow, Math.max(10, autosaveInterval) * 1000)
    return () => clearInterval(t)
  }, [autosaveNow, autosaveInterval])

  const onDrop = useCallback(async (e) => {
    e.preventDefault()
    setDragging(false)
    if (e.dataTransfer?.files?.length) await handleDroppedFiles([...e.dataTransfer.files])
  }, [handleDroppedFiles])

  return (
    <div
      className="app"
      onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
      onDragLeave={(e) => { if (e.target === e.currentTarget) setDragging(false) }}
      onDrop={onDrop}
    >
      <Sidebar />
      <main className="main">
        {route === 'dashboard' && <Dashboard />}
        {route === 'studio' && <Studio />}
        {route === 'history' && <HistoryPanel />}
        {route === 'settings' && <SettingsPanel />}
        {route === 'license' && <LicensePanel />}
        <StatusBar />
      </main>

      {dragging && (
        <div className="dropOverlay" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
          <div className="dropCard">
            <UploadCloud size={44} />
            <h2>Drop images or PDFs</h2>
            <p>PNG · JPG · TIFF · BMP · WebP · PDF — multiple files welcome</p>
          </div>
        </div>
      )}

      {toast && <div className={`toast toast-${toast.kind}`}>{toast.text}</div>}

      {updateInfo?.type === 'ready' && (
        <div className="toast toast-ok" style={{ bottom: 64 }}>
          Update v{updateInfo.version} downloaded —{' '}
          <button className="linkBtn" onClick={() => window.omp?.installUpdate()}>restart to install</button>
        </div>
      )}
    </div>
  )
}
