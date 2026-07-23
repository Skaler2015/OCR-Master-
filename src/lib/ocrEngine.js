// Multi-threaded OCR engine: a pool of Tesseract workers behind a scheduler.
// All assets (worker JS, WASM cores, traineddata) are served from the app
// bundle (public/tesseract, public/tessdata) so recognition is fully offline.
import { createScheduler, createWorker, PSM } from 'tesseract.js'
import { assetUrl } from './utils'

let scheduler = null
let engineCfg = null
let initPromise = null

const listeners = new Set()
export function onEngineEvent(cb) {
  listeners.add(cb)
  return () => listeners.delete(cb)
}
function emit(e) { for (const cb of listeners) cb(e) }

function autoWorkerCount() {
  const cores = navigator.hardwareConcurrency || 4
  return Math.max(1, Math.min(4, cores - 1))
}

async function localAssetsAvailable() {
  try {
    const res = await fetch(assetUrl('tesseract/worker.min.js'), { method: 'HEAD' })
    return res.ok
  } catch { return false }
}

export async function initEngine({ languages = 'eng+hin', workers = 0, psm = '3' } = {}) {
  const cfgKey = `${languages}|${workers}|${psm}`
  if (scheduler && engineCfg === cfgKey) return scheduler
  if (initPromise) { await initPromise; if (engineCfg === cfgKey) return scheduler }

  initPromise = (async () => {
    if (scheduler) { try { await scheduler.terminate() } catch {} scheduler = null }
    emit({ type: 'engine', status: 'starting' })

    const useLocal = await localAssetsAvailable()
    const options = useLocal ? {
      workerPath: assetUrl('tesseract/worker.min.js'),
      corePath: assetUrl('tesseract/core'),
      langPath: assetUrl('tessdata'),
      gzip: true
    } : {} // dev fallback before `npm run assets` has been executed

    const count = workers > 0 ? workers : autoWorkerCount()
    const sched = createScheduler()
    for (let i = 0; i < count; i++) {
      const worker = await createWorker(languages, 1, {
        ...options,
        logger: (m) => {
          if (m.status === 'recognizing text') emit({ type: 'progress', progress: m.progress })
        }
      })
      await worker.setParameters({
        tessedit_pageseg_mode: String(psm) || PSM.AUTO,
        preserve_interword_spaces: '1'
      })
      sched.addWorker(worker)
    }
    scheduler = sched
    engineCfg = cfgKey
    emit({ type: 'engine', status: 'ready', workers: count, languages, offline: useLocal })
  })()

  try { await initPromise } finally { initPromise = null }
  return scheduler
}

function flattenWords(data) {
  if (Array.isArray(data.words) && data.words.length) return data.words
  const words = []
  for (const block of data.blocks || []) {
    for (const para of block.paragraphs || []) {
      for (const line of para.lines || []) {
        for (const w of line.words || []) words.push(w)
      }
    }
  }
  return words
}

/**
 * Recognize one image (canvas or data URL). Returns {text, confidence, words}.
 */
export async function recognize(image, settings) {
  const sched = await initEngine(settings)
  const src = image instanceof HTMLCanvasElement ? image.toDataURL('image/png') : image
  const { data } = await sched.addJob('recognize', src, {}, { text: true, blocks: true })
  const words = flattenWords(data).map((w) => ({
    text: w.text,
    confidence: Math.round(w.confidence),
    bbox: w.bbox ? { x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 } : null
  }))
  return {
    text: (data.text || '').replace(/\n{3,}/g, '\n\n').trim(),
    confidence: Math.round(data.confidence || 0),
    words
  }
}

export async function terminateEngine() {
  if (scheduler) { try { await scheduler.terminate() } catch {} }
  scheduler = null
  engineCfg = null
}
