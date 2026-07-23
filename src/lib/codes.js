// QR + barcode detection, fully offline (jsQR + ZXing).
import jsQR from 'jsqr'
import {
  MultiFormatReader, BarcodeFormat, DecodeHintType,
  RGBLuminanceSource, BinaryBitmap, HybridBinarizer
} from '@zxing/library'

export function detectCodes(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const results = []
  const scale = Math.min(1, 1400 / Math.max(canvas.width, canvas.height))
  let target = canvas
  if (scale < 1) {
    target = document.createElement('canvas')
    target.width = Math.round(canvas.width * scale)
    target.height = Math.round(canvas.height * scale)
    target.getContext('2d').drawImage(canvas, 0, 0, target.width, target.height)
  }
  const tctx = target.getContext('2d', { willReadFrequently: true })
  const imgData = tctx.getImageData(0, 0, target.width, target.height)

  // QR via jsQR
  try {
    const qr = jsQR(imgData.data, target.width, target.height)
    if (qr && qr.data) results.push({ type: 'QR Code', value: qr.data })
  } catch {}

  // 1D barcodes + DataMatrix via ZXing
  try {
    const gray = new Uint8ClampedArray(target.width * target.height)
    const d = imgData.data
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      gray[j] = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0
    }
    const hints = new Map()
    hints.set(DecodeHintType.TRY_HARDER, true)
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
      BarcodeFormat.ITF, BarcodeFormat.CODABAR, BarcodeFormat.DATA_MATRIX
    ])
    const reader = new MultiFormatReader()
    reader.setHints(hints)
    const source = new RGBLuminanceSource(gray, target.width, target.height)
    const bitmap = new BinaryBitmap(new HybridBinarizer(source))
    const res = reader.decode(bitmap)
    if (res) {
      const fmt = Object.keys(BarcodeFormat).find((k) => BarcodeFormat[k] === res.getBarcodeFormat()) || 'Barcode'
      const value = res.getText()
      if (!results.some((r) => r.value === value)) {
        results.push({ type: fmt.replace(/_/g, ' '), value })
      }
    }
  } catch { /* NotFoundException — no barcode present */ }

  return results
}
