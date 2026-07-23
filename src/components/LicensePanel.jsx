import React, { useState } from 'react'
import { useStore } from '../store'
import { KeyRound, BadgeCheck, Clock3, ShieldAlert, Loader2 } from 'lucide-react'

export default function LicensePanel() {
  const license = useStore((s) => s.license)
  const refreshLicense = useStore((s) => s.refreshLicense)
  const notify = useStore((s) => s.notify)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const activate = async () => {
    setBusy(true); setError(null)
    const res = await window.omp?.licenseActivate(key.trim())
    setBusy(false)
    if (!res) { setError('License activation needs the desktop app.'); return }
    if (res.ok) {
      await refreshLicense()
      notify({ kind: 'ok', text: 'License activated — thank you for purchasing OCR Master Pro!' })
      setKey('')
    } else {
      setError(res.error)
    }
  }

  const deactivate = async () => {
    await window.omp?.licenseDeactivate()
    await refreshLicense()
    notify({ kind: 'info', text: 'License removed from this computer.' })
  }

  return (
    <div className="page fadeIn licPage">
      <header className="pageHead">
        <div>
          <h1><KeyRound size={22} /> License</h1>
          <p className="muted">Activation is verified locally — no internet connection required.</p>
        </div>
      </header>

      <section className={`card licCard lic-${license.mode}`}>
        {license.mode === 'licensed' && (
          <>
            <BadgeCheck size={40} />
            <h2>Full version activated</h2>
            <p className="muted">Key {license.key} · All features unlocked on this computer.</p>
            <button className="btn" onClick={deactivate}>Deactivate on this computer</button>
          </>
        )}
        {license.mode === 'trial' && (
          <>
            <Clock3 size={40} />
            <h2>Trial — {license.daysLeft} of {license.trialDays} days left</h2>
            <p className="muted">Every feature is unlocked during the trial. Activate anytime below.</p>
          </>
        )}
        {license.mode === 'expired' && (
          <>
            <ShieldAlert size={40} />
            <h2>Trial expired</h2>
            <p className="muted">OCR and exports are paused. Enter a license key to continue.</p>
          </>
        )}
      </section>

      {license.mode !== 'licensed' && (
        <section className="card">
          <h3>Activate</h3>
          <div className="activateRow">
            <input
              className="keyInput"
              placeholder="OCRM-XXXXX-XXXXX-XXXXX-XXXXX"
              value={key}
              onChange={(e) => setKey(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && activate()}
            />
            <button className="btn primary" onClick={activate} disabled={busy || key.replace(/[^0-9A-Z]/g, '').length < 24}>
              {busy ? <Loader2 size={15} className="spin" /> : <KeyRound size={15} />} Activate
            </button>
          </div>
          {error && <p className="errText">{error}</p>}
          <p className="muted small">Keys are validated offline with a cryptographic signature and stored encrypted on this machine.</p>
        </section>
      )}
    </div>
  )
}
