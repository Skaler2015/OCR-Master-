#!/usr/bin/env node
// Prepares every runtime asset OCR Master Pro needs to work 100% offline:
//   public/tesseract/worker.min.js      – tesseract.js worker (copied from node_modules)
//   public/tesseract/core/*             – tesseract WASM cores (copied from node_modules)
//   public/tessdata/{eng,hin,osd}.traineddata.gz – language models (downloaded once)
//   public/fonts/NotoSansDevanagari-Regular.ttf  – for Hindi PDF export (downloaded once)
//
// Run `npm run assets` once with internet access; afterwards dev + the packaged
// installer are fully offline. `--copy-only` skips downloads (CI-safe).
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const copyOnly = process.argv.includes('--copy-only')

const LANGS = ['eng', 'hin', 'osd']
// Primary: pre-gzipped tessdata CDN. Fallback: official tesseract-ocr GitHub
// repo (uncompressed — we gzip it locally so tesseract.js finds *.traineddata.gz).
const tessdataUrls = (lang) => [
  { url: `https://tessdata.projectnaptha.com/4.0.0/${lang}.traineddata.gz`, gzipped: true },
  { url: `https://raw.githubusercontent.com/tesseract-ocr/tessdata/main/${lang}.traineddata`, gzipped: false }
]
const FONT_URLS = [
  'https://cdn.jsdelivr.net/gh/notofonts/notofonts.github.io/fonts/NotoSansDevanagari/hinted/ttf/NotoSansDevanagari-Regular.ttf',
  'https://raw.githubusercontent.com/notofonts/notofonts.github.io/main/fonts/NotoSansDevanagari/hinted/ttf/NotoSansDevanagari-Regular.ttf'
]

function ensure(dir) { fs.mkdirSync(dir, { recursive: true }) }

function copyTesseractRuntime() {
  const outDir = path.join(root, 'public', 'tesseract')
  const coreOut = path.join(outDir, 'core')
  ensure(coreOut)

  const workerSrc = path.join(root, 'node_modules', 'tesseract.js', 'dist', 'worker.min.js')
  if (fs.existsSync(workerSrc)) {
    fs.copyFileSync(workerSrc, path.join(outDir, 'worker.min.js'))
    console.log('✓ copied tesseract worker')
  } else {
    console.warn('! tesseract.js not installed yet — run npm install first')
    return
  }

  const coreSrc = path.join(root, 'node_modules', 'tesseract.js-core')
  if (fs.existsSync(coreSrc)) {
    for (const f of fs.readdirSync(coreSrc)) {
      if (f.endsWith('.js') || f.endsWith('.wasm')) {
        fs.copyFileSync(path.join(coreSrc, f), path.join(coreOut, f))
      }
    }
    console.log('✓ copied tesseract WASM cores')
  }
}

async function fetchBuf(url) {
  console.log(`↓ downloading ${url}`)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return Buffer.from(await res.arrayBuffer())
}

async function downloadFirst(candidates, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) {
    console.log(`✓ already present: ${path.basename(dest)}`)
    return
  }
  let lastErr = null
  for (const c of candidates) {
    const { url, gzipped } = typeof c === 'string' ? { url: c, gzipped: true } : c
    try {
      let buf = await fetchBuf(url)
      const wantGz = dest.endsWith('.gz')
      const isGz = buf[0] === 0x1f && buf[1] === 0x8b
      if (wantGz && !isGz && gzipped === false) buf = zlib.gzipSync(buf, { level: 9 })
      fs.writeFileSync(dest, buf)
      console.log(`✓ saved ${path.basename(dest)} (${(buf.length / 1048576).toFixed(1)} MB)`)
      return
    } catch (e) {
      lastErr = e
      console.warn(`  … ${e.message}, trying next mirror`)
    }
  }
  throw lastErr
}

async function main() {
  copyTesseractRuntime()
  if (copyOnly) return

  const tessdataDir = path.join(root, 'public', 'tessdata')
  ensure(tessdataDir)
  for (const lang of LANGS) {
    try {
      await downloadFirst(tessdataUrls(lang), path.join(tessdataDir, `${lang}.traineddata.gz`))
    } catch (e) {
      console.error(`! failed to download ${lang}: ${e.message}`)
      process.exitCode = 1
    }
  }

  const fontsDir = path.join(root, 'public', 'fonts')
  ensure(fontsDir)
  try {
    await downloadFirst(FONT_URLS, path.join(fontsDir, 'NotoSansDevanagari-Regular.ttf'))
  } catch (e) {
    console.error(`! failed to download Devanagari font: ${e.message} (Hindi PDF export will fall back to Latin-only text)`)
  }
}

main().catch((e) => { console.error(e); process.exit(1) })
