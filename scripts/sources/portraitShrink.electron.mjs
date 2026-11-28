// portraitShrink.electron.mjs — the Electron half of scripts/sources/portraitShrink.ts.
//
// Run by that module as `electron portraitShrink.electron.mjs <jobs.json>` (an ES module main, Electron 28+), never by hand. Node has
// no image codec and the repo takes no new dependency for one (RULES.md rule 7), but Electron, a
// dev dependency already, ships Chromium's: `nativeImage` decodes PNG and JPEG, resizes with Skia
// and encodes JPEG. No window is opened; the process exits once the jobs are written.
//
// jobs.json: { maxWidth, quality, results, jobs: [{ in, out }] }. Each job is decoded, narrowed to
// `maxWidth` when wider (height in proportion), encoded as JPEG at `quality` and written to `out`.
// The results file gets one row per job: the sizes before and after and the bytes written, or the
// reason it could not be read. Choosing which files to shrink, and whether to keep the result, is
// the TypeScript side's business (tested there); this file only runs the codec.
import { app, nativeImage } from 'electron'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** One job: decode, narrow, encode, write. Never throws; a failure is a row with `error`. */
function shrink(job, spec) {
  const img = nativeImage.createFromPath(job.in)
  if (img.isEmpty()) return { in: job.in, error: 'not decodable' }
  const { width, height } = img.getSize()
  const sized = width > spec.maxWidth ? img.resize({ width: spec.maxWidth, quality: 'best' }) : img
  const jpeg = sized.toJPEG(spec.quality)
  writeFileSync(job.out, jpeg)
  const out = sized.getSize()
  return { in: job.in, out: job.out, width, height, outWidth: out.width, outHeight: out.height, bytes: jpeg.length }
}

const jobsPath = process.argv[2]
// No GPU process, and a throwaway profile, so the run leaves nothing under %APPDATA%\Electron.
app.disableHardwareAcceleration()
app.setPath('userData', mkdtempSync(join(tmpdir(), 'eqc-portrait-')))
app
  .whenReady()
  .then(() => {
    const spec = JSON.parse(readFileSync(jobsPath, 'utf8'))
    writeFileSync(spec.results, JSON.stringify(spec.jobs.map((job) => shrink(job, spec))))
    app.exit(0)
  })
  .catch((err) => {
    console.error(`[portraitShrink] ${String(err)}`)
    app.exit(1)
  })
