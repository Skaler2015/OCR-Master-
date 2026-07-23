// PDF rendering via pdf.js — turns each page into a canvas for OCR.
import * as pdfjsLib from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl

const RENDER_SCALE = 2.2
const MAX_WIDTH = 2400

export async function pdfPageCount(data) {
  const doc = await pdfjsLib.getDocument({ data: data.slice() }).promise
  const n = doc.numPages
  await doc.destroy()
  return n
}

/**
 * Render every page of a PDF to canvases.
 * @param {Uint8Array} data raw pdf bytes
 * @param {(pageNo:number, total:number, canvas:HTMLCanvasElement)=>Promise<void>} onPage
 */
export async function renderPdfPages(data, onPage) {
  const doc = await pdfjsLib.getDocument({ data: data.slice() }).promise
  const total = doc.numPages
  for (let i = 1; i <= total; i++) {
    const page = await doc.getPage(i)
    let viewport = page.getViewport({ scale: RENDER_SCALE })
    if (viewport.width > MAX_WIDTH) {
      viewport = page.getViewport({ scale: RENDER_SCALE * (MAX_WIDTH / viewport.width) })
    }
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    const ctx = canvas.getContext('2d')
    await page.render({ canvasContext: ctx, viewport }).promise
    await onPage(i, total, canvas)
    page.cleanup()
  }
  await doc.destroy()
  return total
}
