import React from 'react'
import { useStore } from '../store'
import { Cpu, ShieldCheck, Loader2 } from 'lucide-react'

export default function StatusBar() {
  const engine = useStore((s) => s.engine)
  const busy = useStore((s) => s.busy)
  const progress = useStore((s) => s.progress)
  const license = useStore((s) => s.license)

  return (
    <footer className="statusBar">
      <span className="statusItem">
        <ShieldCheck size={13} /> 100% local processing
      </span>
      <span className="statusItem">
        <Cpu size={13} />
        {engine.status === 'ready' ? `Engine ready · ${engine.workers} worker${engine.workers > 1 ? 's' : ''}`
          : engine.status === 'starting' ? 'Starting OCR engine…' : 'Engine idle'}
      </span>
      {busy && progress.label && (
        <span className="statusItem"><Loader2 size={13} className="spin" /> {progress.label}</span>
      )}
      <span className="statusSpacer" />
      <span className="statusItem muted">
        {license.mode === 'licensed' ? 'Licensed' : license.mode === 'trial' ? `Trial: ${license.daysLeft} days left` : 'Trial expired'}
      </span>
    </footer>
  )
}
