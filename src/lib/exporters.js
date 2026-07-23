// Export pipeline: TXT, DOCX, XLSX, text PDF and searchable PDF (image +
// invisible OCR text layer). Hindi is handled with the bundled Noto Sans
// Devanagari font for PDFs and the Nirmala UI/Mangal font family for DOCX.
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx'
import ExcelJS from 'exceljs/dist/exceljs.min.js'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import { assetUrl, canvasToUint8 } from './utils'

const hasDevanagari = (s) => /[ऀ-ॿ]/.test(s)

let devanagariFontBytes = null
async function loadDevanagariFont() {
  if (devanagariFontBytes) return devanagariFontBytes
  try {
    const res = await fetch(assetUrl('fonts/NotoSansDevanagari-Regular.ttf'))
    if (res.ok) devanagariFontBytes = new Uint8Array(await res.arrayBuffer())
  } catch {}
  return devanagariFontBytes
}

export function exportTxt(text) {
  return new TextEncoder().encode(text)
}

export async function exportDocx(pages, title = 'OCR Master Pro Document') {
  const children = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: title, font: 'Nirmala UI' })] })
  ]
  pages.forEach((page, idx) => {
    if (pages.length > 1) {
      children.push(new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240 },
        children: [new TextRun({ text: page.name || `Page ${idx + 1}`, font: 'Nirmala UI' })]
      }))
    }
    for (const line of (page.text || '').split('\n')) {
      children.push(new Paragraph({ children: [new TextRun({ text: line, font: 'Nirmala UI', size: 22 })] }))
    }
  })
  const doc = new Document({ sections: [{ children }] })
  const blob = await Packer.toBlob(doc)
  return new Uint8Array(await blob.arrayBuffer())
}

export async function exportXlsx(pages, table = null) {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'OCR Master Pro'
  if (table && table.rows.length) {
    const ws = wb.addWorksheet('Extracted Table')
    for (const row of table.rows) ws.addRow(row)
    ws.columns.forEach((col) => { col.width = 24 })
  }
  const ws2 = wb.addWorksheet('OCR Text')
  ws2.addRow(['Page', 'Confidence %', 'Text'])
  ws2.getRow(1).font = { bold: true }
  pages.forEach((p, i) => {
    ws2.addRow([p.name || `Page ${i + 1}`, p.confidence ?? '', p.text || ''])
  })
  ws2.columns = [{ width: 28 }, { width: 14 }, { width: 100 }]
  const buf = await wb.xlsx.writeBuffer()
  return new Uint8Array(buf)
}

async function embedBestFont(pdfDoc, needsDevanagari) {
  if (needsDevanagari) {
    const bytes = await loadDevanagariFont()
    if (bytes) {
      pdfDoc.registerFontkit(fontkit)
      return { font: await pdfDoc.embedFont(bytes, { subset: false }), unicode: true }
    }
  }
  return { font: await pdfDoc.embedFont(StandardFonts.Helvetica), unicode: false }
}

const sanitizeForWinAnsi = (s) => s.replace(/[^\x20-\x7E -ÿ]/g, '?')

export async function exportPdf(pages, title = 'OCR Master Pro Document') {
  const pdfDoc = await PDFDocument.create()
  pdfDoc.setTitle(title)
  pdfDoc.setProducer('OCR Master Pro')
  const allText = pages.map((p) => p.text || '').join('\n')
  const { font, unicode } = await embedBestFont(pdfDoc, hasDevanagari(allText))

  const pageW = 595.28, pageH = 841.89, margin = 56, size = 11, leading = 16
  const maxWidth = pageW - margin * 2
  let page = pdfDoc.addPage([pageW, pageH])
  let y = pageH - margin

  const writeLine = (text) => {
    let line = unicode ? text : sanitizeForWinAnsi(text)
    while (line.length) {
      let cut = line.length
      while (cut > 1) {
        try { if (font.widthOfTextAtSize(line.slice(0, cut), size) <= maxWidth) break } catch { break }
        const sp = line.lastIndexOf(' ', cut - 1)
        cut = sp > 0 && sp < cut ? sp : cut - 1
      }
      const chunk = line.slice(0, cut)
      if (y < margin) { page = pdfDoc.addPage([pageW, pageH]); y = pageH - margin }
      try { page.drawText(chunk, { x: margin, y, size, font, color: rgb(0.1, 0.1, 0.12) }) } catch {}
      y -= leading
      line = line.slice(cut).trimStart()
      if (!line) break
    }
    if (!text) y -= leading
  }

  for (const p of pages) {
    for (const line of (p.text || '').split('\n')) writeLine(line)
    y -= leading
  }
  return pdfDoc.save()
}

/**
 * Searchable PDF: each page image with an invisible, positioned text layer.
 * pages: [{canvas, words:[{text,bbox}], text}]
 */
export async function exportSearchablePdf(pages, title = 'Searchable PDF') {
  const pdfDoc = await PDFDocument.create()
  pdfDoc.setTitle(title)
  pdfDoc.setProducer('OCR Master Pro')
  const allText = pages.map((p) => p.text || '').join('\n')
  const { font, unicode } = await embedBestFont(pdfDoc, hasDevanagari(allText))

  for (const p of pages) {
    const canvas = p.canvas
    if (!canvas) continue
    const jpg = await canvasToUint8(canvas, 'image/jpeg', 0.85)
    const img = await pdfDoc.embedJpg(jpg)
    const page = pdfDoc.addPage([img.width, img.height])
    page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height })
    for (const w of p.words || []) {
      if (!w.bbox || !w.text?.trim()) continue
      const hpx = Math.max(4, w.bbox.y1 - w.bbox.y0)
      const text = unicode ? w.text : sanitizeForWinAnsi(w.text)
      try {
        page.drawText(text, {
          x: w.bbox.x0,
          y: img.height - w.bbox.y1,
          size: hpx * 0.9,
          font,
          opacity: 0,
          color: rgb(0, 0, 0)
        })
      } catch {}
    }
  }
  return pdfDoc.save()
}
