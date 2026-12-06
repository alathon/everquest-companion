// gen-icon.mts — every icon file the app, its installer and its web page use, drawn from the logo's
// SVG masters in build/logo/. Run after changing a drawing, or to swap the mark:
//
//   npm run gen:icon
//
// THE MARK (owner, 2026-12-05): the Waypoint Compass, the Community Edition's own logo, in the app's
// palette (gold #d9b25f, blue #6fb3d2 on near-black). It replaced the original app's "EQC" tile. The
// Wayfinder Lantern was the runner-up and its drawings stay beside the compass in build/logo/, so a
// later swap is the one `MARK` line below plus a re-run; every output below is regenerated from it.
//
// Each mark is two drawings: the master (256 viewBox) for every size from `smallUpTo` up, and a
// hand-drawn 16 px version, because a master squeezed to 16 px is mush. The 16 slot of every .ico
// always takes the hand-drawn one.
//
// WHAT IT WRITES, and who reads it:
//   build/icon.png        256 px master. The README header shows it.
//   build/icon.ico        the exe, the installer, the shortcuts (electron-builder.yml `win.icon`)
//                         and the main window (src/main/windows.ts), 16 to 256 px.
//   build/tray.ico        the notification-area icon (src/main/tray.ts). Windows asks for the size
//                         the display needs (16 px at 100%, 20 at 125%, 24 at 150%, 32 at 200%)
//                         and takes that frame, instead of a 16 px picture blurred up.
//   site/assets/icon.png  the landing page's top bar mark, 64 px (drawn at 24, sharp at 2x).
//   site/assets/favicon.ico  the landing page's browser tab icon.
//
// Frames up to 48 px are stored as plain bitmaps, larger ones as PNG: every Windows reader (LoadImage
// for the tray and window, the shell, NSIS, the exe resource editor) reads both, and small bitmap
// frames are the form the oldest of them expect.
//
// The SVGs are rasterised by Chromium, through Electron (gen-icon.electron.mjs): no new dependency.

import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The marks drawn so far, and from which size up each one's master is used. */
const MARKS = {
  // The 16 drawing is vector, simplified (no tick ring): it stays crisp drawn again at 20 and 24,
  // where the master's 28 ticks blur into a grey band.
  compass: { label: 'Waypoint Compass', smallUpTo: 24 },
  // The 16 drawing is pixel art: it is only right at exactly 16.
  lantern: { label: 'Wayfinder Lantern', smallUpTo: 16 }
} as const

/** THE ONE LINE A SWAP CHANGES. */
const MARK: keyof typeof MARKS = 'compass'

const APP_SIZES = [256, 128, 64, 48, 40, 32, 24, 20, 16]
const TRAY_SIZES = [48, 40, 32, 24, 20, 16]
const FAVICON_SIZES = [48, 32, 16]
/** Frames this size and under are stored as bitmaps (see the header). */
const BITMAP_UP_TO = 48

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const ELECTRON_HALF = join(root, 'scripts', 'gen-icon.electron.mjs')

interface Raster {
  readonly size: number
  readonly png: Buffer
  readonly rgba: Buffer
}

/** The drawing a frame of `size` px is made from. */
function drawingFor(size: number): string {
  const small = size <= MARKS[MARK].smallUpTo
  return join(root, 'build', 'logo', small ? `${MARK}-16.svg` : `${MARK}.svg`)
}

/** Run the Electron half over every size once; the frames, by size. */
async function rasterise(sizes: readonly number[]): Promise<Map<number, Raster>> {
  const dir = mkdtempSync(join(tmpdir(), 'eqc-gen-icon-'))
  try {
    const results = join(dir, 'results.json')
    const jobs = join(dir, 'jobs.json')
    writeFileSync(jobs, JSON.stringify({ results, jobs: sizes.map((size) => ({ svg: drawingFor(size), size })) }))
    const code = await runElectron(jobs)
    if (code !== 0) throw new Error(`the Electron half exited ${String(code)}`)
    const rows = JSON.parse(readFileSync(results, 'utf8')) as { size: number; png?: string; rgba?: string; error?: string }[]
    const out = new Map<number, Raster>()
    for (const r of rows) {
      if (r.png === undefined || r.rgba === undefined) throw new Error(`${String(r.size)} px: ${r.error ?? 'no pixels'}`)
      out.set(r.size, { size: r.size, png: Buffer.from(r.png, 'base64'), rgba: Buffer.from(r.rgba, 'base64') })
    }
    return out
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function runElectron(jobsPath: string): Promise<number> {
  const electron = createRequire(import.meta.url)('electron') as string
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  return new Promise((resolve, reject) => {
    const child = spawn(electron, [ELECTRON_HALF, jobsPath], { env, stdio: 'inherit', windowsHide: true })
    child.on('error', reject)
    child.on('exit', (code) => resolve(code ?? 1))
  })
}

/**
 * One ICO bitmap frame: a BITMAPINFOHEADER (height doubled, as ICO wants), the 32-bit BGRA pixels
 * bottom-up with straight alpha, then the 1-bit AND mask (set where the pixel is fully clear).
 */
function bitmapFrame(r: Raster): Buffer {
  const n = r.size
  const maskStride = Math.ceil(n / 32) * 4
  const header = Buffer.alloc(40)
  header.writeUInt32LE(40, 0)
  header.writeInt32LE(n, 4)
  header.writeInt32LE(n * 2, 8)
  header.writeUInt16LE(1, 12) // planes
  header.writeUInt16LE(32, 14) // bits per pixel
  header.writeUInt32LE(n * n * 4 + maskStride * n, 20) // image size
  const pixels = Buffer.alloc(n * n * 4)
  const mask = Buffer.alloc(maskStride * n)
  for (let y = 0; y < n; y++) {
    const row = n - 1 - y
    for (let x = 0; x < n; x++) {
      const s = (y * n + x) * 4
      const d = (row * n + x) * 4
      pixels[d] = r.rgba[s + 2]
      pixels[d + 1] = r.rgba[s + 1]
      pixels[d + 2] = r.rgba[s]
      pixels[d + 3] = r.rgba[s + 3]
      if (r.rgba[s + 3] === 0) mask[row * maskStride + (x >> 3)] |= 0x80 >> (x & 7)
    }
  }
  return Buffer.concat([header, pixels, mask])
}

/** An .ico holding one frame per size, in the order given. */
function icoFile(frames: readonly Raster[]): Buffer {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(1, 2) // type 1 = icon
  header.writeUInt16LE(frames.length, 4)
  const images = frames.map((f) => (f.size <= BITMAP_UP_TO ? bitmapFrame(f) : f.png))
  let offset = 6 + frames.length * 16
  const entries = frames.map((f, i) => {
    const e = Buffer.alloc(16)
    e[0] = f.size >= 256 ? 0 : f.size // width, 0 = 256
    e[1] = f.size >= 256 ? 0 : f.size // height
    e.writeUInt16LE(1, 4) // planes
    e.writeUInt16LE(32, 6) // bits per pixel
    e.writeUInt32LE(images[i].length, 8)
    e.writeUInt32LE(offset, 12)
    offset += images[i].length
    return e
  })
  return Buffer.concat([header, ...entries, ...images])
}

function write(rel: string, bytes: Buffer, note: string): void {
  const path = join(root, rel)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, bytes)
  console.log(`wrote ${rel} (${String(bytes.length)} bytes, ${note})`)
}

const all = [...new Set([...APP_SIZES, ...TRAY_SIZES, ...FAVICON_SIZES, 64])]
const frames = await rasterise(all)
/** The frame of `size` px; every size asked for above was rendered or rasterise threw. */
function frame(size: number): Raster {
  const f = frames.get(size)
  if (f === undefined) throw new Error(`no ${String(size)} px frame`)
  return f
}
const pick = (sizes: readonly number[]): Raster[] => sizes.map(frame)
const master = frame(256).png

console.log(`${MARKS[MARK].label}: master from ${String(MARKS[MARK].smallUpTo + 1)} px up, the 16 drawing below`)
write('build/icon.png', master, '256x256')
write('build/icon.ico', icoFile(pick(APP_SIZES)), `frames ${APP_SIZES.join('/')}`)
write('build/tray.ico', icoFile(pick(TRAY_SIZES)), `frames ${TRAY_SIZES.join('/')}`)
write('site/assets/icon.png', frame(64).png, '64x64')
write('site/assets/favicon.ico', icoFile(pick(FAVICON_SIZES)), `frames ${FAVICON_SIZES.join('/')}`)
