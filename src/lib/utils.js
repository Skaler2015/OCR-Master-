export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

export const assetUrl = (p) => new URL(p, document.baseURI).href

export function bufferToDataUrl(data, mime = 'image/png') {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk))
  }
  return `data:${mime};base64,${btoa(bin)}`
}

export function mimeFromName(name) {
  const ext = (name.split('.').pop() || '').toLowerCase()
  return { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', bmp: 'image/bmp', webp: 'image/webp', gif: 'image/gif', tif: 'image/tiff', tiff: 'image/tiff', pdf: 'application/pdf' }[ext] || 'application/octet-stream'
}

export function canvasToBlob(canvas, type = 'image/png', quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

export async function canvasToUint8(canvas, type = 'image/png', quality) {
  const blob = await canvasToBlob(canvas, type, quality)
  return new Uint8Array(await blob.arrayBuffer())
}

export function loadImageFromUrl(url) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not decode image'))
    img.src = url
  })
}

export function imageToCanvas(img, maxDim = 4096) {
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round((img.naturalWidth || img.width) * scale)
  canvas.height = Math.round((img.naturalHeight || img.height) * scale)
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas
}

export function formatBytes(n) {
  if (n < 1024) return `${n} B`
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1048576).toFixed(1)} MB`
}

export function formatDate(ts) {
  return new Date(ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export function downloadFallback(name, data, mime) {
  const blob = new Blob([data], { type: mime })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

export async function saveAs(defaultName, filterName, extensions, data) {
  if (window.omp) {
    return window.omp.saveFile({ defaultName, filterName, extensions, data })
  }
  downloadFallback(defaultName, data, 'application/octet-stream')
  return { ok: true, path: defaultName }
}
