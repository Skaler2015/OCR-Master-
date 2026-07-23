# OCR Master Pro

Professional, **fully-offline** desktop OCR software for Windows.
Hindi (हिन्दी) + English recognition powered by Tesseract, wrapped in a premium
Electron + React desktop experience.

![stack](https://img.shields.io/badge/Electron-31-blue) ![stack](https://img.shields.io/badge/React-18-61dafb) ![stack](https://img.shields.io/badge/Tesseract.js-5-green)

## Highlights

- **100% local processing** — documents never leave the machine; results, history
  and the license are stored AES-256-GCM encrypted per machine.
- **Hindi + English OCR** in a single pass (`eng+hin`), full Unicode output.
- **Multi-threaded engine** — a Tesseract worker pool sized to your CPU.
- **Image OCR, multi-page PDF OCR, batch OCR** with drag & drop and multi-select.
- **Preprocessing pipeline**: auto-deskew (projection profile), auto-crop,
  median de-noise, sharpen/enhance, Otsu binarize, brightness & contrast, rotation, zoom.
- **Confidence scores** per page and per word.
- **Exports**: TXT, DOCX, XLSX, text PDF, **searchable PDF** (invisible text layer),
  and one-click batch export of all formats.
- **Extras**: QR + barcode reading, heuristic table extraction, AI rule-based text
  cleanup (English + Hindi aware), spell check (OS-native + OCR artifact scan),
  search & replace, scanner (WIA) and camera import, history, recent files, auto-save.
- **Commercial-ready**: 14-day trial, offline HMAC-signed license keys, automatic
  updates (electron-updater, generic feed), error logs, NSIS installer.

## Project layout

```
electron/          Main process: window, IPC, secure storage, license, updater, WIA scanner, logs
src/               React renderer
  lib/             OCR engine, preprocessing, PDF render, exporters, codes, table, text tools
  components/      Dashboard, OCR Studio, editor, history, settings, license UI
scripts/           Offline asset fetcher + license key generator
public/            Offline runtime assets (created by `npm run assets`)
```

## Getting started (development)

```bash
npm install
npm run assets        # one-time, needs internet: tessdata (eng/hin/osd), WASM cores, Devanagari font
npm run build         # build the renderer
npm start             # launch Electron
```

For hot-reload development run `npm run dev` in one terminal and
`VITE_DEV_SERVER_URL=http://localhost:5173 npx electron .` in another.

> After `npm run assets` has been run once, the app — including dev mode —
> works with no internet connection at all.

## Building the Windows installer

```bash
npm run dist          # → release/OCR-Master-Pro-Setup-<version>.exe (NSIS)
```

The installer bundles the tessdata language models, Tesseract WASM cores and the
Noto Sans Devanagari font, so end users need zero downloads.

## Licensing system

- Keys look like `OCRM-XXXXX-XXXXX-XXXXX-XXXXX` and are validated **offline**
  (HMAC-SHA256 signature over a random seed).
- Generate keys to sell: `npm run keygen -- 10` prints 10 keys.
- Change `SIGNING_SECRET` in `electron/license.js` before shipping and keep it private.
- Trial: 14 days, tracked in the encrypted machine-bound store.

## Automatic updates

`electron-builder.yml` uses the generic provider. Host the `latest.yml` and the
installer produced by `npm run dist` on any static HTTPS server and point
`publish.url` at it. Offline machines silently skip update checks.

## Notes & limits

- Handwriting: basic support via the "Raw line — handwriting" layout mode; print
  recognition is where Tesseract shines.
- Scanner import uses Windows WIA via PowerShell — no extra drivers or native modules.
- Searchable-PDF Hindi text uses per-glyph embedding (no complex shaping); text
  search/selection works, ligature rendering in the invisible layer may differ.
