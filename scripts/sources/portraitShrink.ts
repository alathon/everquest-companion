// portraitShrink.ts — boss portraits are shipped at the size the app draws them, not the wiki's.
//
// Owner, 2026-11-28: "Smaller boss pictures is fine because the icons are pretty small anyways".
// The 32 portraits were 4.9 MB as fetched (four full-size PNGs alone 2.8 MB, 918 and 900 px wide)
// while the largest place any screen draws one is a Raid Targets card in the comfortable density:
// `minmax(180px, 1fr)` columns (BossView `minCol`) at least 640 px of content wide (the 900 px
// window minimum), so at most about 244 CSS px wide and 120 high (`imgH`), `object-fit: cover`
// from the top. Twice that for a high-DPI screen is `PORTRAIT_MAX_WIDTH`. The compact card (116 px
// columns, 70 high) and the map pin's hover (44 x 44, mapPinChrome.tsx) are smaller.
//
// JPEG, because every portrait is opaque (checked 2026-11-28: no pixel below full alpha in any of
// the 32) and JPEG is a format the app already loads: three portraits were fetched as JPEG, the
// `eqimg://` handler sniffs the bytes, and `cacheCandidateNames` probes `.jpg` beside `.png`. The
// file keeps its cache stem; only the extension changes, and the original is removed.
//
// Runs in `fetch-wiki-images.mts` after the fetch, so a portrait fetched later ships small too,
// and with `--offline` over the files already on disk with no request at all. It is idempotent:
// a JPEG already within the width and under `PORTRAIT_SMALL_BYTES` is left alone, and a result is
// kept only when it is clearly smaller than what it replaces, so a second run re-encodes nothing.
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { constants, setPriority, tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Twice the widest a screen draws a portrait (about 244 CSS px, see the header). */
export const PORTRAIT_MAX_WIDTH = 480
/** JPEG quality for a re-encoded portrait: no visible loss at card size. */
export const PORTRAIT_JPEG_QUALITY = 82
/** A JPEG this small and within the width is already done. */
export const PORTRAIT_SMALL_BYTES = 40 * 1024

const here = dirname(fileURLToPath(import.meta.url))
const ELECTRON_HALF = join(here, 'portraitShrink.electron.mjs')

/** Width and height from a PNG's IHDR or a JPEG's first SOF marker; null for anything else. */
export function imageSize(buf: Uint8Array): { width: number; height: number } | null {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50) {
    return { width: view.getUint32(16), height: view.getUint32(20) }
  }
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null
  let at = 2
  while (at + 9 < buf.length && buf[at] === 0xff) {
    if (isFrameHeader(buf[at + 1])) return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) }
    at += 2 + view.getUint16(at + 2)
  }
  return null
}

/** SOF0 to SOF15, except DHT (C4), JPG (C8) and DAC (CC), which are not frame headers. */
function isFrameHeader(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
}

/** Whether a portrait's bytes are worth re-encoding: not a JPEG, too wide, or too heavy. */
export function needsShrink(buf: Uint8Array): boolean {
  const isJpeg = buf.length > 2 && buf[0] === 0xff && buf[1] === 0xd8
  const size = imageSize(buf)
  if (!isJpeg || size === null) return true
  return size.width > PORTRAIT_MAX_WIDTH || buf.length > PORTRAIT_SMALL_BYTES
}

/** A re-encode is kept only when it saves at least a tenth: no churn, no generation loss. */
export function keepShrunk(before: number, after: number): boolean {
  return after < before * 0.9
}

/** The same cache stem with the `.jpg` extension (`imageCache.ts` `cacheFileName` for JPEG). */
export function jpegNameFor(path: string): string {
  return join(dirname(path), `${basename(path).replace(/\.[^.]+$/, '')}.jpg`)
}

interface Row {
  readonly in: string
  readonly out?: string
  readonly width?: number
  readonly outWidth?: number
  readonly bytes?: number
  readonly error?: string
}

export interface ShrinkReport {
  /** Bytes of every portrait handed in, before and after. */
  readonly before: number
  readonly after: number
  /** The files replaced, as `old name -> new name (w -> w px, bytes -> bytes)`. */
  readonly changed: readonly string[]
}

/** Run the Electron half over the jobs at below-normal priority; resolves when it exits. */
function runElectron(jobsPath: string): Promise<number> {
  const electron = createRequire(import.meta.url)('electron') as string
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  return new Promise((resolve, reject) => {
    const child = spawn(electron, [ELECTRON_HALF, jobsPath], { env, stdio: 'inherit', windowsHide: true })
    if (child.pid !== undefined) {
      try {
        setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL)
      } catch {
        // A priority the OS refuses costs speed, not the result.
      }
    }
    child.on('error', reject)
    child.on('exit', (code) => resolve(code ?? 1))
  })
}

/** Put one row's result in place of its original, when it is worth it. Returns a report line. */
function adopt(row: Row, original: number): { bytes: number; line: string | null } {
  if (row.out === undefined || row.bytes === undefined || !keepShrunk(original, row.bytes)) {
    return { bytes: original, line: null }
  }
  const target = jpegNameFor(row.in)
  writeFileSync(target, readFileSync(row.out))
  if (target !== row.in) rmSync(row.in)
  const sizes = `${String(row.width)} -> ${String(row.outWidth)} px, ${String(original)} -> ${String(row.bytes)} bytes`
  return { bytes: row.bytes, line: `${basename(row.in)} -> ${basename(target)} (${sizes})` }
}

/** Shrink the portraits at `paths` in place (see the header). Paths that need nothing are counted, untouched. */
export async function shrinkPortraits(paths: readonly string[]): Promise<ShrinkReport> {
  const sizes = new Map(paths.map((p) => [p, statSync(p).size]))
  const todo = paths.filter((p) => needsShrink(readFileSync(p)))
  const total = [...sizes.values()].reduce((n, b) => n + b, 0)
  if (todo.length === 0) return { before: total, after: total, changed: [] }
  const dir = mkdtempSync(join(tmpdir(), 'eqc-portraits-'))
  try {
    const results = join(dir, 'results.json')
    const jobs = todo.map((p, i) => ({ in: p, out: join(dir, `${String(i)}.jpg`) }))
    const jobsPath = join(dir, 'jobs.json')
    writeFileSync(jobsPath, JSON.stringify({ maxWidth: PORTRAIT_MAX_WIDTH, quality: PORTRAIT_JPEG_QUALITY, results, jobs }))
    const code = await runElectron(jobsPath)
    if (code !== 0) throw new Error(`the Electron codec exited ${String(code)}`)
    const rows = JSON.parse(readFileSync(results, 'utf8')) as Row[]
    let after = total
    const changed: string[] = []
    for (const row of rows) {
      const original = sizes.get(row.in) ?? 0
      if (row.error !== undefined) console.warn(`[portraitShrink] ${basename(row.in)}: ${row.error}`)
      const done = adopt(row, original)
      after += done.bytes - original
      if (done.line !== null) changed.push(done.line)
    }
    return { before: total, after, changed }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
