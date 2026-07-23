// Scanner acquisition on Windows via WIA (Windows Image Acquisition) COM,
// driven through PowerShell so no native module is required.
const { spawn } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')

const PS_SCRIPT = `
$ErrorActionPreference = 'Stop'
$out = $args[0]
$deviceManager = New-Object -ComObject WIA.DeviceManager
$device = $null
foreach ($info in $deviceManager.DeviceInfos) {
  if ($info.Type -eq 1) { $device = $info.Connect(); break }
}
if ($device -eq $null) {
  $dialog = New-Object -ComObject WIA.CommonDialog
  $device = $dialog.ShowSelectDevice(1, $true, $false)
}
if ($device -eq $null) { Write-Error 'No scanner found'; exit 2 }
$item = $device.Items.Item(1)
$dialog = New-Object -ComObject WIA.CommonDialog
$image = $dialog.ShowTransfer($item, '{B96B3CAF-0728-11D3-9D7B-0000F81EF32E}')
if ($image -eq $null) { Write-Error 'Scan cancelled'; exit 3 }
if (Test-Path $out) { Remove-Item $out -Force }
$image.SaveFile($out)
`

function scanFromScanner(logger) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve({ ok: false, error: 'Scanner acquisition is available on Windows only.' })
      return
    }
    const outFile = path.join(os.tmpdir(), `ocrmp-scan-${Date.now()}.png`)
    const ps = spawn('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-Command', PS_SCRIPT, outFile
    ], { windowsHide: true })

    let stderr = ''
    ps.stderr.on('data', (d) => { stderr += d.toString() })
    ps.on('error', (e) => {
      logger.error('scanner', 'PowerShell spawn failed', e.message)
      resolve({ ok: false, error: 'Could not start the scanner bridge.' })
    })
    ps.on('close', (code) => {
      if (code === 0 && fs.existsSync(outFile)) {
        const buf = fs.readFileSync(outFile)
        try { fs.unlinkSync(outFile) } catch {}
        resolve({ ok: true, name: 'Scanned document.png', data: buf })
      } else {
        logger.error('scanner', `WIA scan failed (code ${code})`, stderr)
        const friendly = code === 2 ? 'No scanner was found. Connect a scanner and try again.'
          : code === 3 ? 'Scan was cancelled.'
          : 'Scanning failed. Check that your scanner is connected and its driver installed.'
        resolve({ ok: false, error: friendly })
      }
    })
  })
}

module.exports = { scanFromScanner }
