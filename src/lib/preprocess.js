// Pure-canvas image preprocessing pipeline: rotation, brightness/contrast,
// grayscale, median noise removal, sharpen/enhance, Otsu threshold,
// projection-profile deskew and content auto-crop. Everything runs locally.

function getCtx(canvas) { return canvas.getContext('2d', { willReadFrequently: true }) }

export function rotateCanvas(src, deg) {
  const rad = (deg * Math.PI) / 180
  const out = document.createElement('canvas')
  if (Math.abs(deg % 180) === 90) { out.width = src.height; out.height = src.width }
  else if (deg % 360 === 0) { out.width = src.width; out.height = src.height }
  else {
    const c = Math.abs(Math.cos(rad)); const s = Math.abs(Math.sin(rad))
    out.width = Math.round(src.width * c + src.height * s)
    out.height = Math.round(src.width * s + src.height * c)
  }
  const ctx = getCtx(out)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.translate(out.width / 2, out.height / 2)
  ctx.rotate(rad)
  ctx.drawImage(src, -src.width / 2, -src.height / 2)
  return out
}

function applyBrightnessContrast(data, brightness, contrast) {
  const b = (brightness / 100) * 128
  const c = contrast / 100
  const f = (259 * (c * 255 + 255)) / (255 * (259 - c * 255))
  for (let i = 0; i < data.length; i += 4) {
    for (let k = 0; k < 3; k++) {
      let v = data[i + k] + b
      v = f * (v - 128) + 128
      data[i + k] = v < 0 ? 0 : v > 255 ? 255 : v
    }
  }
}

function toGrayscale(data) {
  for (let i = 0; i < data.length; i += 4) {
    const g = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) | 0
    data[i] = data[i + 1] = data[i + 2] = g
  }
}

function medianFilter(imgData, w, h) {
  const src = imgData.data
  const out = new Uint8ClampedArray(src)
  const win = new Uint8ClampedArray(9)
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let n = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          win[n++] = src[((y + dy) * w + (x + dx)) * 4]
        }
      }
      win.sort()
      const m = win[4]
      const i = (y * w + x) * 4
      out[i] = out[i + 1] = out[i + 2] = m
    }
  }
  src.set(out)
}

function sharpenAndStretch(imgData, w, h) {
  const src = imgData.data
  // contrast stretch on luminance percentiles
  const hist = new Uint32Array(256)
  for (let i = 0; i < src.length; i += 4) hist[src[i]]++
  const total = w * h
  let lo = 0, hi = 255, acc = 0
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > total * 0.02) { lo = v; break } }
  acc = 0
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > total * 0.02) { hi = v; break } }
  const range = Math.max(1, hi - lo)
  const lut = new Uint8ClampedArray(256)
  for (let v = 0; v < 256; v++) lut[v] = ((v - lo) * 255) / range
  for (let i = 0; i < src.length; i += 4) {
    src[i] = lut[src[i]]; src[i + 1] = lut[src[i + 1]]; src[i + 2] = lut[src[i + 2]]
  }
  // unsharp-style 3x3 sharpen
  const copy = new Uint8ClampedArray(src)
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4
      for (let k = 0; k < 3; k++) {
        const v = 5 * copy[i + k]
          - copy[i - 4 + k] - copy[i + 4 + k]
          - copy[i - w * 4 + k] - copy[i + w * 4 + k]
        src[i + k] = v < 0 ? 0 : v > 255 ? 255 : v
      }
    }
  }
}

function otsuThreshold(imgData) {
  const src = imgData.data
  const hist = new Uint32Array(256)
  for (let i = 0; i < src.length; i += 4) hist[src[i]]++
  const total = src.length / 4
  let sum = 0
  for (let v = 0; v < 256; v++) sum += v * hist[v]
  let sumB = 0, wB = 0, maxVar = 0, thresh = 128
  for (let v = 0; v < 256; v++) {
    wB += hist[v]
    if (wB === 0) continue
    const wF = total - wB
    if (wF === 0) break
    sumB += v * hist[v]
    const mB = sumB / wB
    const mF = (sum - sumB) / wF
    const between = wB * wF * (mB - mF) * (mB - mF)
    if (between > maxVar) { maxVar = between; thresh = v }
  }
  for (let i = 0; i < src.length; i += 4) {
    const bin = src[i] > thresh ? 255 : 0
    src[i] = src[i + 1] = src[i + 2] = bin
  }
  return thresh
}

// --- deskew: projection-profile scoring on a downscaled binarized copy ---
function collectDarkPixels(canvas, maxDim = 700, cap = 40000) {
  const scale = Math.min(1, maxDim / Math.max(canvas.width, canvas.height))
  const w = Math.max(1, Math.round(canvas.width * scale))
  const h = Math.max(1, Math.round(canvas.height * scale))
  const tmp = document.createElement('canvas')
  tmp.width = w; tmp.height = h
  const ctx = getCtx(tmp)
  ctx.drawImage(canvas, 0, 0, w, h)
  const imgData = ctx.getImageData(0, 0, w, h)
  toGrayscale(imgData.data)
  const thresh = (() => {
    const clone = new ImageData(new Uint8ClampedArray(imgData.data), w, h)
    return otsuThreshold(clone)
  })()
  const pts = []
  const data = imgData.data
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / cap)))
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      if (data[(y * w + x) * 4] < thresh) pts.push(x, y)
    }
  }
  return { pts, w, h }
}

export function estimateSkewAngle(canvas) {
  const { pts, h } = collectDarkPixels(canvas)
  if (pts.length < 200) return 0
  let bestAngle = 0
  let bestScore = -1
  for (let deg = -8; deg <= 8; deg += 0.4) {
    const rad = (deg * Math.PI) / 180
    const sin = Math.sin(rad), cos = Math.cos(rad)
    const rows = new Float64Array(h * 2)
    for (let i = 0; i < pts.length; i += 2) {
      const y = Math.round(pts[i] * sin + pts[i + 1] * cos) + Math.floor(h / 2)
      if (y >= 0 && y < rows.length) rows[y]++
    }
    let score = 0
    for (let r = 0; r < rows.length; r++) score += rows[r] * rows[r]
    if (score > bestScore) { bestScore = score; bestAngle = deg }
  }
  return Math.abs(bestAngle) < 0.3 ? 0 : bestAngle
}

export function autoCrop(canvas, margin = 14) {
  const w = canvas.width, h = canvas.height
  const ctx = getCtx(canvas)
  const imgData = ctx.getImageData(0, 0, w, h)
  const data = imgData.data
  // estimate background from border pixels
  let bg = 0, n = 0
  for (let x = 0; x < w; x += 4) {
    bg += data[x * 4] * 0.299 + data[x * 4 + 1] * 0.587 + data[x * 4 + 2] * 0.114; n++
    const i = ((h - 1) * w + x) * 4
    bg += data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114; n++
  }
  bg /= n
  const dark = bg > 128
  const cut = dark ? bg - 40 : bg + 40
  let minX = w, minY = h, maxX = 0, maxY = 0
  const step = Math.max(1, Math.floor(Math.max(w, h) / 1200))
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4
      const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114
      const isContent = dark ? lum < cut : lum > cut
      if (isContent) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return canvas
  minX = Math.max(0, minX - margin); minY = Math.max(0, minY - margin)
  maxX = Math.min(w - 1, maxX + margin); maxY = Math.min(h - 1, maxY + margin)
  const cw = maxX - minX + 1, ch = maxY - minY + 1
  if (cw * ch > w * h * 0.96) return canvas // nothing meaningful to crop
  const out = document.createElement('canvas')
  out.width = cw; out.height = ch
  getCtx(out).drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch)
  return out
}

/**
 * Run the full preprocessing pipeline.
 * @param {HTMLCanvasElement} source
 * @param {object} opts {rotation, brightness, contrast, grayscale, noise, enhance, threshold, deskew, autocrop}
 */
export function applyPipeline(source, opts) {
  let canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  getCtx(canvas).drawImage(source, 0, 0)

  if (opts.rotation) canvas = rotateCanvas(canvas, opts.rotation)

  const needsPixels = opts.brightness || opts.contrast || opts.grayscale || opts.noise || opts.enhance || opts.threshold
  if (needsPixels) {
    const ctx = getCtx(canvas)
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height)
    if (opts.brightness || opts.contrast) applyBrightnessContrast(imgData.data, opts.brightness || 0, opts.contrast || 0)
    if (opts.grayscale || opts.noise || opts.threshold) toGrayscale(imgData.data)
    if (opts.noise) medianFilter(imgData, canvas.width, canvas.height)
    if (opts.enhance) sharpenAndStretch(imgData, canvas.width, canvas.height)
    if (opts.threshold) otsuThreshold(imgData)
    ctx.putImageData(imgData, 0, 0)
  }

  if (opts.deskew) {
    const angle = estimateSkewAngle(canvas)
    if (angle !== 0) canvas = rotateCanvas(canvas, -angle)
  }
  if (opts.autocrop) canvas = autoCrop(canvas)
  return canvas
}
