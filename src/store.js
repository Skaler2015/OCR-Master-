import { create } from 'zustand'
import { uid, bufferToDataUrl, mimeFromName, loadImageFromUrl, imageToCanvas } from './lib/utils'
import { applyPipeline } from './lib/preprocess'
import { renderPdfPages } from './lib/pdf'
import { recognize, initEngine, onEngineEvent } from './lib/ocrEngine'
import { aiCleanup, spellScan, countWords } from './lib/textTools'
import { detectCodes } from './lib/codes'
import { extractTable } from './lib/table'

const DEFAULT_SETTINGS = {
  theme: 'dark',
  languages: 'eng+hin',
  psm: '3',
  workers: 0,
  autosave: true,
  autosaveInterval: 30,
  autoUpdate: true,
  spellcheck: true,
  preprocess: { grayscale: true, noise: false, deskew: true, autocrop: false, enhance: false, threshold: false, brightness: 0, contrast: 0 }
}

const omp = () => window.omp || null

async function pageToCanvas(page, prep, rotation) {
  const img = await loadImageFromUrl(page.srcUrl)
  const base = imageToCanvas(img)
  return applyPipeline(base, { ...prep, rotation })
}

export const useStore = create((set, get) => ({
  route: 'dashboard',
  settings: DEFAULT_SETTINGS,
  license: { mode: 'trial', daysLeft: 14, trialDays: 14 },
  appInfo: { version: '1.0.0', platform: 'browser' },
  engine: { status: 'idle', workers: 0, offline: true },
  pages: [],
  activeId: null,
  busy: false,
  progress: { done: 0, total: 0, label: '' },
  history: [],
  recent: [],
  toast: null,
  updateInfo: null,

  // ---------- boot ----------
  init: async () => {
    onEngineEvent((e) => {
      if (e.type === 'engine') set({ engine: { status: e.status, workers: e.workers || 0, offline: e.offline !== false } })
    })
    const api = omp()
    if (!api) return
    try {
      const [settings, license, history, recent, appInfo] = await Promise.all([
        api.getSettings(), api.licenseStatus(), api.historyList(), api.recentList(), api.appInfo()
      ])
      set({
        settings: { ...DEFAULT_SETTINGS, ...settings, preprocess: { ...DEFAULT_SETTINGS.preprocess, ...(settings.preprocess || {}) } },
        license, history, recent, appInfo
      })
      api.onUpdateEvent((ev) => set({ updateInfo: ev }))
      const saved = await api.autosaveRead()
      if (saved?.pages?.length) set({ autosaveAvailable: saved })
    } catch (e) {
      console.error(e)
    }
  },

  setRoute: (route) => set({ route }),
  notify: (toast) => {
    set({ toast })
    if (toast) setTimeout(() => { if (get().toast === toast) set({ toast: null }) }, 4000)
  },

  updateSettings: async (patch) => {
    const next = {
      ...get().settings,
      ...patch,
      preprocess: { ...get().settings.preprocess, ...(patch.preprocess || {}) }
    }
    set({ settings: next })
    const api = omp()
    if (api) await api.setSettings(next)
  },

  refreshLicense: async () => {
    const api = omp()
    if (api) set({ license: await api.licenseStatus() })
  },

  // ---------- ingest ----------
  addFilesFromPayloads: async (payloads) => {
    const { notify } = get()
    set({ busy: true, progress: { done: 0, total: payloads.length, label: 'Importing files…' } })
    try {
      for (const payload of payloads) {
        if (!payload) continue
        const mime = mimeFromName(payload.name)
        const data = payload.data instanceof Uint8Array ? payload.data : new Uint8Array(payload.data)
        if (mime === 'application/pdf') {
          await renderPdfPages(data, async (n, total, canvas) => {
            set({ progress: { done: n, total, label: `Rendering ${payload.name} — page ${n}/${total}` } })
            get()._pushPage({
              name: `${payload.name} · p${n}`,
              srcUrl: canvas.toDataURL('image/jpeg', 0.88),
              source: 'pdf',
              width: canvas.width,
              height: canvas.height
            })
          })
        } else if (mime.startsWith('image/')) {
          const url = bufferToDataUrl(data, mime)
          const img = await loadImageFromUrl(url)
          const canvas = imageToCanvas(img)
          get()._pushPage({
            name: payload.name,
            srcUrl: mime === 'image/tiff' || mime === 'image/bmp' ? canvas.toDataURL('image/png') : url,
            source: 'image',
            width: canvas.width,
            height: canvas.height
          })
        }
        if (payload.path) {
          const api = omp()
          if (api) {
            api.recentAdd({ name: payload.name, path: payload.path })
            set({ recent: await api.recentList() })
          }
        }
      }
    } catch (e) {
      console.error(e)
      omp()?.logError('Import failed', e.stack || e.message)
      notify({ kind: 'error', text: `Import failed: ${e.message}` })
    } finally {
      set({ busy: false, progress: { done: 0, total: 0, label: '' } })
    }
  },

  _pushPage: (partial) => {
    const page = {
      id: uid(),
      rotation: 0,
      status: 'ready',
      ocr: null,
      codes: null,
      table: null,
      previewUrl: null,
      ...partial
    }
    set((s) => ({ pages: [...s.pages, page], activeId: s.activeId || page.id, route: 'studio' }))
    return page
  },

  addCanvasPage: (name, canvas, source) => {
    get()._pushPage({
      name,
      srcUrl: canvas.toDataURL('image/jpeg', 0.9),
      source,
      width: canvas.width,
      height: canvas.height
    })
  },

  openFiles: async (kind) => {
    const api = omp()
    if (!api) { get().notify({ kind: 'error', text: 'File dialogs need the desktop app.' }); return }
    const payloads = await api.openFiles(kind)
    if (payloads.length) await get().addFilesFromPayloads(payloads)
  },

  handleDroppedFiles: async (files) => {
    const payloads = []
    for (const file of files) {
      const ok = /\.(png|jpe?g|bmp|webp|gif|tiff?|pdf)$/i.test(file.name)
      if (!ok) continue
      const data = new Uint8Array(await file.arrayBuffer())
      const path = omp()?.pathForFile?.(file) || null
      payloads.push({ name: file.name, path, data })
    }
    if (payloads.length) await get().addFilesFromPayloads(payloads)
    else get().notify({ kind: 'error', text: 'Drop images (PNG/JPG/TIFF/BMP/WebP) or PDF files.' })
  },

  setActive: (id) => set({ activeId: id }),
  removePage: (id) => set((s) => {
    const pages = s.pages.filter((p) => p.id !== id)
    return { pages, activeId: s.activeId === id ? (pages[0]?.id || null) : s.activeId }
  }),
  clearPages: () => set({ pages: [], activeId: null }),

  patchPage: (id, patch) => set((s) => ({
    pages: s.pages.map((p) => (p.id === id ? { ...p, ...patch } : p))
  })),

  rotatePage: (id, delta) => {
    const p = get().pages.find((x) => x.id === id)
    if (p) get().patchPage(id, { rotation: ((p.rotation + delta) % 360 + 360) % 360, previewUrl: null })
  },

  // ---------- preview ----------
  buildPreview: async (id) => {
    const s = get()
    const page = s.pages.find((p) => p.id === id)
    if (!page) return
    try {
      const canvas = await pageToCanvas(page, s.settings.preprocess, page.rotation)
      get().patchPage(id, { previewUrl: canvas.toDataURL('image/jpeg', 0.85) })
    } catch (e) {
      omp()?.logError('Preview failed', e.message)
    }
  },

  // ---------- OCR ----------
  warmEngine: async () => {
    const { settings } = get()
    try {
      await initEngine({ languages: settings.languages, workers: settings.workers, psm: settings.psm })
    } catch (e) {
      omp()?.logError('Engine init failed', e.stack || e.message)
      get().notify({ kind: 'error', text: 'OCR engine failed to start. Check error logs in Settings.' })
    }
  },

  runOcr: async (ids) => {
    const s = get()
    if (s.license.mode === 'expired') {
      get().notify({ kind: 'error', text: 'Trial expired — activate a license to continue OCR.' })
      set({ route: 'license' })
      return
    }
    const targets = s.pages.filter((p) => ids.includes(p.id))
    if (!targets.length) return
    set({ busy: true, progress: { done: 0, total: targets.length, label: 'Recognizing…' } })
    let done = 0
    const t0 = performance.now()
    try {
      await get().warmEngine()
      const { settings } = get()
      await Promise.all(targets.map(async (page) => {
        get().patchPage(page.id, { status: 'ocr' })
        try {
          const canvas = await pageToCanvas(page, settings.preprocess, page.rotation)
          const result = await recognize(canvas, { languages: settings.languages, workers: settings.workers, psm: settings.psm })
          get().patchPage(page.id, { status: 'done', ocr: result })
        } catch (e) {
          omp()?.logError(`OCR failed for ${page.name}`, e.stack || e.message)
          get().patchPage(page.id, { status: 'error' })
        }
        done++
        set({ progress: { done, total: targets.length, label: `Recognizing ${done}/${targets.length}` } })
      }))
      const secs = ((performance.now() - t0) / 1000).toFixed(1)
      const doneOk = get().pages.filter((p) => ids.includes(p.id) && p.ocr)
      const avgConf = doneOk.length
        ? Math.round(doneOk.reduce((a, p) => a + p.ocr.confidence, 0) / doneOk.length)
        : 0
      const chars = doneOk.reduce((a, p) => a + p.ocr.text.length, 0)
      const api = omp()
      if (api && doneOk.length) {
        await api.historyAdd({
          name: doneOk.length === 1 ? doneOk[0].name : `${doneOk.length} pages`,
          pages: doneOk.length,
          confidence: avgConf,
          chars,
          seconds: Number(secs),
          snippet: (doneOk[0].ocr.text || '').slice(0, 140)
        })
        set({ history: await api.historyList() })
      }
      get().notify({ kind: 'ok', text: `OCR finished — ${doneOk.length} page(s), avg confidence ${avgConf}% in ${secs}s` })
    } finally {
      set({ busy: false, progress: { done: 0, total: 0, label: '' } })
    }
  },

  setPageText: (id, text) => {
    const p = get().pages.find((x) => x.id === id)
    if (p?.ocr) get().patchPage(id, { ocr: { ...p.ocr, text } })
  },

  cleanupPage: (id) => {
    const p = get().pages.find((x) => x.id === id)
    if (p?.ocr) {
      get().patchPage(id, { ocr: { ...p.ocr, text: aiCleanup(p.ocr.text) } })
      get().notify({ kind: 'ok', text: 'AI cleanup applied.' })
    }
  },

  scanCodes: async (id) => {
    const s = get()
    const page = s.pages.find((p) => p.id === id)
    if (!page) return
    const canvas = await pageToCanvas(page, { }, page.rotation)
    const codes = detectCodes(canvas)
    get().patchPage(id, { codes })
    get().notify(codes.length
      ? { kind: 'ok', text: `Found ${codes.length} code(s).` }
      : { kind: 'info', text: 'No QR or barcode detected on this page.' })
  },

  extractPageTable: (id) => {
    const p = get().pages.find((x) => x.id === id)
    if (!p?.ocr?.words?.length) {
      get().notify({ kind: 'error', text: 'Run OCR first, then extract the table.' })
      return
    }
    const table = extractTable(p.ocr.words, p.width)
    get().patchPage(id, { table })
    get().notify(table.rows.length
      ? { kind: 'ok', text: `Table extracted: ${table.rows.length} rows × ${table.cols} columns.` }
      : { kind: 'info', text: 'No table structure detected.' })
  },

  spellIssues: (id) => {
    const p = get().pages.find((x) => x.id === id)
    return p?.ocr ? spellScan(p.ocr.text) : []
  },

  // ---------- autosave ----------
  autosaveNow: async () => {
    const { pages, settings } = get()
    if (!settings.autosave) return
    const api = omp()
    if (!api) return
    const payload = {
      ts: Date.now(),
      pages: pages.filter((p) => p.ocr).map((p) => ({
        name: p.name, text: p.ocr.text, confidence: p.ocr.confidence
      }))
    }
    if (payload.pages.length) await api.autosaveWrite(payload)
  },

  stats: () => {
    const h = get().history
    return {
      docs: h.length,
      pages: h.reduce((a, e) => a + (e.pages || 1), 0),
      chars: h.reduce((a, e) => a + (e.chars || 0), 0),
      avgConf: h.length ? Math.round(h.reduce((a, e) => a + (e.confidence || 0), 0) / h.length) : 0,
      words: countWords(get().pages.map((p) => p.ocr?.text || '').join(' '))
    }
  }
}))
