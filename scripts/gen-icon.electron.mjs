// gen-icon.electron.mjs — the Electron half of scripts/gen-icon.mts: SVG in, pixels out.
//
// Run by that script as `electron gen-icon.electron.mjs <jobs.json>`, never by hand. Node has no
// SVG renderer and the repo takes no new dependency for one (RULES.md rule 7), but Electron, a dev
// dependency already, ships Chromium's (the same pattern as sources/portraitShrink.electron.mjs).
// One hidden window, never shown; the process exits once the results are written.
//
// jobs.json: { results, jobs: [{ svg, size }] }. Each SVG file is drawn onto a size x size canvas
// AS A VECTOR (its root element is given that width and height first, so Chromium rasterises it at
// the target size rather than scaling a bitmap), and the result row carries the canvas as PNG and
// as straight (not premultiplied) RGBA, both base64. Which drawing goes to which size, and how the
// frames are packed, is the TypeScript side's business; this file only renders.
import { app, BrowserWindow } from 'electron'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** The SVG text with its root sized to `size` px, as a data URL. */
function sized(svgPath, size) {
  const text = readFileSync(svgPath, 'utf8').replace(/<svg\b/, `<svg width="${size}" height="${size}"`)
  return `data:image/svg+xml;base64,${Buffer.from(text).toString('base64')}`
}

// Runs in the page: draw one SVG at one size, answer { png, rgba } as base64.
const RENDER = `(async (src, size) => {
  const img = new Image()
  img.src = src
  await img.decode()
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d', { colorSpace: 'srgb' })
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, size, size)
  const rgba = ctx.getImageData(0, 0, size, size).data
  let bin = ''
  for (let i = 0; i < rgba.length; i += 0x8000) bin += String.fromCharCode(...rgba.subarray(i, i + 0x8000))
  return { png: c.toDataURL('image/png').split(',')[1], rgba: btoa(bin) }
})`

const jobsPath = process.argv[2]
// No GPU process, and a throwaway profile, so the run leaves nothing under %APPDATA%\Electron.
app.disableHardwareAcceleration()
app.setPath('userData', mkdtempSync(join(tmpdir(), 'eqc-gen-icon-')))
app
  .whenReady()
  .then(async () => {
    const spec = JSON.parse(readFileSync(jobsPath, 'utf8'))
    const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true } })
    await win.loadURL('data:text/html,<!doctype html><title>gen-icon</title>')
    const rows = []
    for (const job of spec.jobs) {
      try {
        const call = `${RENDER}(${JSON.stringify(sized(job.svg, job.size))}, ${String(job.size)})`
        rows.push({ ...job, ...(await win.webContents.executeJavaScript(call)) })
      } catch (err) {
        rows.push({ ...job, error: String(err) })
      }
    }
    writeFileSync(spec.results, JSON.stringify(rows))
    app.exit(0)
  })
  .catch((err) => {
    console.error(err)
    app.exit(1)
  })
