import React, { useEffect, useMemo, useState } from 'react'
import { useStore } from '../store'
import EditorPanel from './EditorPanel'
import ExportMenu from './ExportMenu'
import {
  Play, PlaySquare, Trash2, RotateCw, RotateCcw, ZoomIn, ZoomOut,
  Wand2, Crop, AlignHorizontalJustifyCenter, Eraser, SunMedium,
  Contrast, ImagePlus, X, Loader2, ScanLine
} from 'lucide-react'

function PrepToggle({ icon: Icon, label, active, onClick }) {
  return (
    <button className={`chip ${active ? 'chipOn' : ''}`} onClick={onClick} title={label}>
      <Icon size={14} /> {label}
    </button>
  )
}

export default function Studio() {
  const pages = useStore((s) => s.pages)
  const activeId = useStore((s) => s.activeId)
  const setActive = useStore((s) => s.setActive)
  const removePage = useStore((s) => s.removePage)
  const clearPages = useStore((s) => s.clearPages)
  const rotatePage = useStore((s) => s.rotatePage)
  const runOcr = useStore((s) => s.runOcr)
  const busy = useStore((s) => s.busy)
  const progress = useStore((s) => s.progress)
  const settings = useStore((s) => s.settings)
  const updateSettings = useStore((s) => s.updateSettings)
  const buildPreview = useStore((s) => s.buildPreview)
  const openFiles = useStore((s) => s.openFiles)

  const [zoom, setZoom] = useState(1)
  const active = useMemo(() => pages.find((p) => p.id === activeId), [pages, activeId])
  const prep = settings.preprocess

  useEffect(() => {
    if (active && !active.previewUrl) {
      const t = setTimeout(() => buildPreview(active.id), 150)
      return () => clearTimeout(t)
    }
  }, [active, buildPreview])

  const setPrep = (patch) => {
    updateSettings({ preprocess: patch })
    pages.forEach((p) => useStore.getState().patchPage(p.id, { previewUrl: null }))
  }

  if (!pages.length) {
    return (
      <div className="page fadeIn emptyStudio">
        <ScanLine size={56} className="dim" />
        <h2>No documents yet</h2>
        <p className="muted">Drag &amp; drop images or PDFs anywhere, or pick files to begin.</p>
        <button className="btn primary" onClick={() => openFiles('any')}><ImagePlus size={16} /> Add files</button>
      </div>
    )
  }

  return (
    <div className="studio fadeIn">
      {/* page strip */}
      <div className="pageStrip">
        <button className="thumbAdd" onClick={() => openFiles('any')} title="Add more files"><ImagePlus size={18} /></button>
        {pages.map((p) => (
          <div key={p.id} className={`thumb ${p.id === activeId ? 'thumbActive' : ''}`} onClick={() => setActive(p.id)}>
            <img src={p.previewUrl || p.srcUrl} alt={p.name} draggable={false} />
            <div className="thumbMeta">
              <span className="ellipsis">{p.name}</span>
              {p.status === 'ocr' && <Loader2 size={12} className="spin" />}
              {p.ocr && <span className={`confDot conf-${p.ocr.confidence >= 85 ? 'hi' : p.ocr.confidence >= 60 ? 'mid' : 'lo'}`}>{p.ocr.confidence}%</span>}
            </div>
            <button className="thumbClose" onClick={(e) => { e.stopPropagation(); removePage(p.id) }}><X size={12} /></button>
          </div>
        ))}
      </div>

      {/* toolbar */}
      <div className="toolbar">
        <div className="toolGroup">
          <button className="btn primary" disabled={busy || !active} onClick={() => active && runOcr([active.id])}>
            <Play size={15} /> Run OCR
          </button>
          <button className="btn" disabled={busy} onClick={() => runOcr(pages.map((p) => p.id))}>
            <PlaySquare size={15} /> OCR all ({pages.length})
          </button>
        </div>

        <div className="toolGroup chips">
          <PrepToggle icon={Wand2} label="Grayscale" active={prep.grayscale} onClick={() => setPrep({ grayscale: !prep.grayscale })} />
          <PrepToggle icon={AlignHorizontalJustifyCenter} label="Deskew" active={prep.deskew} onClick={() => setPrep({ deskew: !prep.deskew })} />
          <PrepToggle icon={Crop} label="Auto-crop" active={prep.autocrop} onClick={() => setPrep({ autocrop: !prep.autocrop })} />
          <PrepToggle icon={Eraser} label="De-noise" active={prep.noise} onClick={() => setPrep({ noise: !prep.noise })} />
          <PrepToggle icon={Wand2} label="Enhance" active={prep.enhance} onClick={() => setPrep({ enhance: !prep.enhance })} />
          <PrepToggle icon={Contrast} label="Binarize" active={prep.threshold} onClick={() => setPrep({ threshold: !prep.threshold })} />
        </div>

        <div className="toolGroup sliders">
          <label title="Brightness"><SunMedium size={14} />
            <input type="range" min={-80} max={80} value={prep.brightness}
              onChange={(e) => setPrep({ brightness: Number(e.target.value) })} />
          </label>
          <label title="Contrast"><Contrast size={14} />
            <input type="range" min={-80} max={80} value={prep.contrast}
              onChange={(e) => setPrep({ contrast: Number(e.target.value) })} />
          </label>
        </div>

        <div className="toolGroup">
          <button className="iconBtn" title="Rotate left" onClick={() => active && rotatePage(active.id, -90)}><RotateCcw size={16} /></button>
          <button className="iconBtn" title="Rotate right" onClick={() => active && rotatePage(active.id, 90)}><RotateCw size={16} /></button>
          <button className="iconBtn" title="Zoom out" onClick={() => setZoom((z) => Math.max(0.2, z - 0.2))}><ZoomOut size={16} /></button>
          <span className="zoomLabel">{Math.round(zoom * 100)}%</span>
          <button className="iconBtn" title="Zoom in" onClick={() => setZoom((z) => Math.min(4, z + 0.2))}><ZoomIn size={16} /></button>
          <ExportMenu />
          <button className="iconBtn danger" title="Clear all pages" onClick={clearPages}><Trash2 size={16} /></button>
        </div>
      </div>

      {busy && progress.total > 0 && (
        <div className="progressBar">
          <div className="progressFill" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
          <span>{progress.label}</span>
        </div>
      )}

      {/* workspace */}
      <div className="workspace">
        <div className="viewer">
          {active && (
            <div className="viewerInner" style={{ transform: `scale(${zoom})` }}>
              <img src={active.previewUrl || active.srcUrl} alt={active.name} draggable={false} />
            </div>
          )}
        </div>
        <EditorPanel />
      </div>
    </div>
  )
}
