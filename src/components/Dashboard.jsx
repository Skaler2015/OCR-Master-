import React from 'react'
import { useStore } from '../store'
import {
  ImagePlus, FileText, Camera, Printer, FolderClock,
  Gauge, FileStack, Type, BarChart3
} from 'lucide-react'
import CameraModal from './CameraModal'
import { formatDate } from '../lib/utils'
import { bufferToDataUrl, loadImageFromUrl, imageToCanvas } from '../lib/utils'

export default function Dashboard() {
  const openFiles = useStore((s) => s.openFiles)
  const recent = useStore((s) => s.recent)
  const history = useStore((s) => s.history)
  const stats = useStore((s) => s.stats)
  const notify = useStore((s) => s.notify)
  const addCanvasPage = useStore((s) => s.addCanvasPage)
  const addFilesFromPayloads = useStore((s) => s.addFilesFromPayloads)
  const [cameraOpen, setCameraOpen] = React.useState(false)
  const st = stats()

  const scan = async () => {
    const api = window.omp
    if (!api) { notify({ kind: 'error', text: 'Scanning needs the desktop app.' }); return }
    notify({ kind: 'info', text: 'Contacting scanner…' })
    const res = await api.scan()
    if (res.ok) {
      const url = bufferToDataUrl(res.data, 'image/png')
      const img = await loadImageFromUrl(url)
      addCanvasPage(res.name, imageToCanvas(img), 'scanner')
      notify({ kind: 'ok', text: 'Scan imported.' })
    } else {
      notify({ kind: 'error', text: res.error })
    }
  }

  const openRecent = async (r) => {
    const api = window.omp
    if (!api) return
    const payload = await api.readPath(r.path)
    if (payload) await addFilesFromPayloads([payload])
    else notify({ kind: 'error', text: 'File not found — it may have been moved or deleted.' })
  }

  const actions = [
    { icon: ImagePlus, title: 'Image OCR', sub: 'PNG, JPG, TIFF, BMP, WebP', onClick: () => openFiles('image') },
    { icon: FileText, title: 'PDF OCR', sub: 'Multi-page, scanned PDFs', onClick: () => openFiles('pdf') },
    { icon: FileStack, title: 'Batch OCR', sub: 'Select many files at once', onClick: () => openFiles('any') },
    { icon: Printer, title: 'Scan', sub: 'Acquire from a scanner (WIA)', onClick: scan },
    { icon: Camera, title: 'Camera', sub: 'Capture a document photo', onClick: () => setCameraOpen(true) }
  ]

  return (
    <div className="page fadeIn">
      <header className="pageHead">
        <div>
          <h1>Welcome back</h1>
          <p className="muted">Everything runs locally — your documents never leave this computer.</p>
        </div>
      </header>

      <section className="quickGrid">
        {actions.map(({ icon: Icon, title, sub, onClick }) => (
          <button key={title} className="quickCard" onClick={onClick}>
            <div className="quickIcon"><Icon size={22} /></div>
            <div className="quickTitle">{title}</div>
            <div className="quickSub">{sub}</div>
          </button>
        ))}
      </section>

      <section className="statRow">
        <div className="statCard"><FileStack size={18} /><div><b>{st.docs}</b><span>OCR runs</span></div></div>
        <div className="statCard"><BarChart3 size={18} /><div><b>{st.pages}</b><span>Pages processed</span></div></div>
        <div className="statCard"><Type size={18} /><div><b>{st.chars.toLocaleString()}</b><span>Characters extracted</span></div></div>
        <div className="statCard"><Gauge size={18} /><div><b>{st.avgConf}%</b><span>Avg. confidence</span></div></div>
      </section>

      <div className="twoCol">
        <section className="card">
          <h3><FolderClock size={16} /> Recent files</h3>
          {recent.length === 0 && <p className="muted small">Files you open will appear here.</p>}
          <ul className="list">
            {recent.slice(0, 8).map((r) => (
              <li key={r.path + r.ts}>
                <button className="listBtn" onClick={() => openRecent(r)} title={r.path}>
                  <span className="ellipsis">{r.name}</span>
                  <time>{formatDate(r.ts)}</time>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <h3><Gauge size={16} /> Latest results</h3>
          {history.length === 0 && <p className="muted small">Run your first OCR to see results here.</p>}
          <ul className="list">
            {history.slice(0, 8).map((h, i) => (
              <li key={h.ts + '-' + i} className="histRow">
                <span className="ellipsis">{h.name}</span>
                <span className={`confChip conf-${h.confidence >= 85 ? 'hi' : h.confidence >= 60 ? 'mid' : 'lo'}`}>{h.confidence}%</span>
                <time>{formatDate(h.ts)}</time>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {cameraOpen && <CameraModal onClose={() => setCameraOpen(false)} />}
    </div>
  )
}
