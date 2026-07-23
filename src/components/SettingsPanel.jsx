import React, { useState } from 'react'
import { useStore } from '../store'
import { Settings, Languages, Cpu, Save, RefreshCw, FileWarning, Loader2 } from 'lucide-react'

function Row({ label, hint, children }) {
  return (
    <div className="settingRow">
      <div><b>{label}</b>{hint && <p className="muted small">{hint}</p>}</div>
      <div>{children}</div>
    </div>
  )
}

export default function SettingsPanel() {
  const settings = useStore((s) => s.settings)
  const updateSettings = useStore((s) => s.updateSettings)
  const appInfo = useStore((s) => s.appInfo)
  const notify = useStore((s) => s.notify)
  const [checking, setChecking] = useState(false)

  const checkUpdates = async () => {
    setChecking(true)
    const res = await window.omp?.checkUpdates()
    setChecking(false)
    if (res && !res.ok) notify({ kind: 'info', text: res.error })
    else notify({ kind: 'ok', text: 'Checking for updates…' })
  }

  return (
    <div className="page fadeIn">
      <header className="pageHead">
        <div>
          <h1><Settings size={22} /> Settings</h1>
          <p className="muted">OCR Master Pro v{appInfo.version}</p>
        </div>
      </header>

      <section className="card">
        <h3><Languages size={16} /> Recognition</h3>
        <Row label="Languages" hint="Hindi and English can run together in one pass.">
          <select value={settings.languages} onChange={(e) => updateSettings({ languages: e.target.value })}>
            <option value="eng+hin">Hindi + English</option>
            <option value="hin">Hindi only (हिन्दी)</option>
            <option value="eng">English only</option>
          </select>
        </Row>
        <Row label="Page layout mode" hint="How the engine segments the page before reading.">
          <select value={settings.psm} onChange={(e) => updateSettings({ psm: e.target.value })}>
            <option value="3">Automatic (default)</option>
            <option value="6">Single uniform block</option>
            <option value="4">Single column</option>
            <option value="11">Sparse text</option>
            <option value="13">Raw line — handwriting (basic)</option>
          </select>
        </Row>
        <Row label="Worker threads" hint="More workers process batches faster. Auto uses CPU cores − 1.">
          <select value={settings.workers} onChange={(e) => updateSettings({ workers: Number(e.target.value) })}>
            <option value={0}>Auto</option>
            {[1, 2, 3, 4, 6, 8].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </Row>
      </section>

      <section className="card">
        <h3><Save size={16} /> Workspace</h3>
        <Row label="Auto-save recognized text" hint="Recovers your work after a crash or restart.">
          <input type="checkbox" className="switch" checked={settings.autosave}
            onChange={(e) => updateSettings({ autosave: e.target.checked })} />
        </Row>
        <Row label="Auto-save interval (seconds)">
          <input type="number" min={10} max={600} value={settings.autosaveInterval}
            onChange={(e) => updateSettings({ autosaveInterval: Number(e.target.value) || 30 })} />
        </Row>
        <Row label="Inline spell check" hint="Uses the operating system spell checker in the text editor.">
          <input type="checkbox" className="switch" checked={settings.spellcheck}
            onChange={(e) => updateSettings({ spellcheck: e.target.checked })} />
        </Row>
      </section>

      <section className="card">
        <h3><Cpu size={16} /> Application</h3>
        <Row label="Automatic updates" hint="Checks the update server in the background. Fully silent when offline.">
          <input type="checkbox" className="switch" checked={settings.autoUpdate}
            onChange={(e) => updateSettings({ autoUpdate: e.target.checked })} />
        </Row>
        <Row label="Check for updates now">
          <button className="btn sm" onClick={checkUpdates} disabled={checking}>
            {checking ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />} Check
          </button>
        </Row>
        <Row label="Error logs" hint="Open the local log folder for troubleshooting.">
          <button className="btn sm" onClick={() => window.omp?.openLogs()}><FileWarning size={14} /> Open logs</button>
        </Row>
      </section>
    </div>
  )
}
