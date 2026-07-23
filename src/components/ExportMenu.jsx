import React, { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { exportTxt, exportDocx, exportXlsx, exportPdf, exportSearchablePdf } from '../lib/exporters'
import { loadImageFromUrl, imageToCanvas, saveAs } from '../lib/utils'
import { applyPipeline } from '../lib/preprocess'
import { Download, FileText, FileType2, FileSpreadsheet, FileOutput, FileSearch, FolderDown, Loader2 } from 'lucide-react'

export default function ExportMenu() {
  const [open, setOpen] = useState(false)
  const [working, setWorking] = useState(false)
  const ref = useRef(null)
  const pages = useStore((s) => s.pages)
  const activeId = useStore((s) => s.activeId)
  const notify = useStore((s) => s.notify)
  const license = useStore((s) => s.license)
  const settings = useStore((s) => s.settings)

  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const donePages = pages.filter((p) => p.ocr)
  const active = pages.find((p) => p.id === activeId)

  const guard = () => {
    if (license.mode === 'expired') {
      notify({ kind: 'error', text: 'Trial expired — activate a license to export.' })
      return false
    }
    if (!donePages.length) {
      notify({ kind: 'error', text: 'Nothing to export yet — run OCR first.' })
      return false
    }
    return true
  }

  const exportPages = (scope) => scope === 'page' && active?.ocr ? [active] : donePages

  const asExportShape = (list) => list.map((p) => ({ name: p.name, text: p.ocr.text, confidence: p.ocr.confidence }))

  const run = async (fn) => {
    setWorking(true)
    try { await fn() } catch (e) {
      window.omp?.logError('Export failed', e.stack || e.message)
      notify({ kind: 'error', text: `Export failed: ${e.message}` })
    } finally { setWorking(false); setOpen(false) }
  }

  const doTxt = () => run(async () => {
    if (!guard()) return
    const list = exportPages('all')
    const text = list.map((p) => p.ocr.text).join('\n\n----------\n\n')
    const res = await saveAs('ocr-text.txt', 'Text file', ['txt'], exportTxt(text))
    if (res.ok) notify({ kind: 'ok', text: 'TXT exported.' })
  })

  const doDocx = () => run(async () => {
    if (!guard()) return
    const data = await exportDocx(asExportShape(exportPages('all')))
    const res = await saveAs('ocr-document.docx', 'Word document', ['docx'], data)
    if (res.ok) notify({ kind: 'ok', text: 'DOCX exported.' })
  })

  const doXlsx = () => run(async () => {
    if (!guard()) return
    const table = active?.table?.rows?.length ? active.table : null
    const data = await exportXlsx(asExportShape(exportPages('all')), table)
    const res = await saveAs('ocr-data.xlsx', 'Excel workbook', ['xlsx'], data)
    if (res.ok) notify({ kind: 'ok', text: 'Excel exported.' })
  })

  const doPdf = () => run(async () => {
    if (!guard()) return
    const data = await exportPdf(asExportShape(exportPages('all')))
    const res = await saveAs('ocr-document.pdf', 'PDF document', ['pdf'], data)
    if (res.ok) notify({ kind: 'ok', text: 'PDF exported.' })
  })

  const doSearchablePdf = () => run(async () => {
    if (!guard()) return
    const list = exportPages('all')
    const withCanvas = []
    for (const p of list) {
      const img = await loadImageFromUrl(p.srcUrl)
      const canvas = applyPipeline(imageToCanvas(img), { ...settings.preprocess, rotation: p.rotation })
      withCanvas.push({ canvas, words: p.ocr.words, text: p.ocr.text })
    }
    const data = await exportSearchablePdf(withCanvas)
    const res = await saveAs('searchable.pdf', 'Searchable PDF', ['pdf'], data)
    if (res.ok) notify({ kind: 'ok', text: 'Searchable PDF exported — text is selectable over the scan.' })
  })

  const doBatch = () => run(async () => {
    if (!guard()) return
    const api = window.omp
    if (!api) { notify({ kind: 'error', text: 'Batch export needs the desktop app.' }); return }
    const dir = await api.chooseDir()
    if (!dir) return
    const list = exportPages('all')
    const shaped = asExportShape(list)
    const [txt, docx, xlsx, pdf] = await Promise.all([
      exportTxt(shaped.map((p) => p.text).join('\n\n----------\n\n')),
      exportDocx(shaped),
      exportXlsx(shaped),
      exportPdf(shaped)
    ])
    await api.writeIn({ dir, name: 'ocr-text.txt', data: txt })
    await api.writeIn({ dir, name: 'ocr-document.docx', data: docx })
    await api.writeIn({ dir, name: 'ocr-data.xlsx', data: xlsx })
    await api.writeIn({ dir, name: 'ocr-document.pdf', data: pdf })
    notify({ kind: 'ok', text: `Batch export complete — 4 files written to ${dir}` })
  })

  return (
    <div className="exportWrap" ref={ref}>
      <button className="btn accent" onClick={() => setOpen(!open)} disabled={working}>
        {working ? <Loader2 size={15} className="spin" /> : <Download size={15} />} Export
      </button>
      {open && (
        <div className="menu">
          <button onClick={doTxt}><FileText size={15} /> Plain text (.txt)</button>
          <button onClick={doDocx}><FileType2 size={15} /> Word (.docx)</button>
          <button onClick={doXlsx}><FileSpreadsheet size={15} /> Excel (.xlsx)</button>
          <button onClick={doPdf}><FileOutput size={15} /> PDF (text)</button>
          <button onClick={doSearchablePdf}><FileSearch size={15} /> Searchable PDF</button>
          <hr />
          <button onClick={doBatch}><FolderDown size={15} /> Batch export (all formats)</button>
        </div>
      )}
    </div>
  )
}
