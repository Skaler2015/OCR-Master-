// Heuristic table extraction from OCR word geometry: rows are clustered by
// vertical position, columns by the shared gaps in horizontal occupancy.

export function extractTable(words, pageWidth) {
  const usable = (words || []).filter((w) => w.bbox && w.text?.trim())
  if (usable.length < 4) return { rows: [], cols: 0 }

  const heights = usable.map((w) => w.bbox.y1 - w.bbox.y0).sort((a, b) => a - b)
  const medH = heights[Math.floor(heights.length / 2)] || 12
  const rowTol = Math.max(6, medH * 0.7)

  // cluster into rows
  const sorted = [...usable].sort((a, b) => (a.bbox.y0 + a.bbox.y1) - (b.bbox.y0 + b.bbox.y1))
  const rows = []
  for (const w of sorted) {
    const cy = (w.bbox.y0 + w.bbox.y1) / 2
    const row = rows.find((r) => Math.abs(r.cy - cy) < rowTol)
    if (row) {
      row.words.push(w)
      row.cy = (row.cy * (row.words.length - 1) + cy) / row.words.length
    } else {
      rows.push({ cy, words: [w] })
    }
  }

  // column boundaries from horizontal occupancy gaps
  const width = Math.max(1, Math.round(pageWidth || Math.max(...usable.map((w) => w.bbox.x1))))
  const occupancy = new Uint16Array(width)
  for (const w of usable) {
    for (let x = Math.max(0, w.bbox.x0 | 0); x < Math.min(width, w.bbox.x1 | 0); x++) occupancy[x]++
  }
  const minGap = Math.max(10, medH * 1.2)
  const boundaries = []
  let gapStart = -1
  for (let x = 0; x < width; x++) {
    if (occupancy[x] === 0) {
      if (gapStart < 0) gapStart = x
    } else if (gapStart >= 0) {
      if (x - gapStart >= minGap && gapStart > 0) boundaries.push((gapStart + x) / 2)
      gapStart = -1
    }
  }

  const colOf = (w) => {
    const cx = (w.bbox.x0 + w.bbox.x1) / 2
    let c = 0
    for (const b of boundaries) { if (cx > b) c++; else break }
    return c
  }

  const nCols = boundaries.length + 1
  const outRows = rows
    .sort((a, b) => a.cy - b.cy)
    .map((r) => {
      const cells = new Array(nCols).fill('')
      for (const w of r.words.sort((a, b) => a.bbox.x0 - b.bbox.x0)) {
        const c = colOf(w)
        cells[c] = cells[c] ? cells[c] + ' ' + w.text : w.text
      }
      return cells.map((c) => c.trim())
    })
    .filter((cells) => cells.some((c) => c))

  return { rows: outRows, cols: nCols }
}

export function tableToTSV(table) {
  return table.rows.map((r) => r.join('\t')).join('\n')
}
