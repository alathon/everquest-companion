// The boss portraits ship at the size the app draws them (scripts/sources/portraitShrink.ts,
// owner 2026-11-28). The rules that pick a file and keep a result are pure; the codec is Electron's
// and runs only in `npm run fetch:images`. The last test pins the bundle itself: a fetch that adds
// a portrait without the shrink step fails here.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  imageSize,
  jpegNameFor,
  keepShrunk,
  needsShrink,
  PORTRAIT_MAX_WIDTH,
  PORTRAIT_SMALL_BYTES
} from '../scripts/sources/portraitShrink.ts'

/** A PNG signature and IHDR stating the size; the rest of the file is not read. */
function pngOf(width: number, height: number): Uint8Array {
  const buf = new Uint8Array(33)
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  const view = new DataView(buf.buffer)
  view.setUint32(16, width)
  view.setUint32(20, height)
  return buf
}

/** SOI, an APP0 segment to step over, then SOF0 stating the size, padded to `bytes`. */
function jpegOf(width: number, height: number, bytes = 64): Uint8Array {
  const buf = new Uint8Array(Math.max(bytes, 40))
  buf.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08])
  const view = new DataView(buf.buffer)
  view.setUint16(13, height)
  view.setUint16(15, width)
  return buf
}

test('imageSize reads a PNG IHDR and steps over JPEG segments to the frame header', () => {
  assert.deepEqual(imageSize(pngOf(918, 639)), { width: 918, height: 639 })
  assert.deepEqual(imageSize(jpegOf(300, 225)), { width: 300, height: 225 })
  assert.equal(imageSize(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0, 0, 0, 0, 0, 0, 0, 0])), null)
})

test('a PNG always shrinks; a JPEG only when too wide or too heavy', () => {
  assert.equal(needsShrink(pngOf(200, 270)), true)
  assert.equal(needsShrink(jpegOf(PORTRAIT_MAX_WIDTH, 700)), false)
  assert.equal(needsShrink(jpegOf(PORTRAIT_MAX_WIDTH + 1, 700)), true)
  assert.equal(needsShrink(jpegOf(211, 409, PORTRAIT_SMALL_BYTES + 1)), true)
})

test('a result is kept only when it saves at least a tenth (no churn on a second run)', () => {
  assert.equal(keepShrunk(100_000, 20_000), true)
  assert.equal(keepShrunk(50_000, 46_000), false)
})

test('the shrunk file keeps its cache stem with a .jpg extension', () => {
  assert.equal(jpegNameFor(join('a', 'url-0a6c36dc.png')), join('a', 'url-0a6c36dc.jpg'))
  assert.equal(jpegNameFor(join('a', 'url-2e5221e7.jpg')), join('a', 'url-2e5221e7.jpg'))
})

const DIR = join(import.meta.dirname, '..', 'resources', 'wiki-images')
const MANIFEST = join(DIR, 'manifest.json')

// A JPEG over PORTRAIT_SMALL_BYTES is allowed: a second encode saved under a tenth (keepShrunk),
// so the first one stands. What the bundle must never hold again is a PNG or a full-size picture.
test('every shipped boss portrait is a JPEG no wider than the cap', { skip: !existsSync(MANIFEST) }, () => {
  const m = JSON.parse(readFileSync(MANIFEST, 'utf8')) as { images: { file: string; kind: string }[] }
  const bosses = m.images.filter((i) => i.kind === 'boss')
  assert.ok(bosses.length > 0)
  const big = bosses.filter((i) => {
    const buf = readFileSync(join(DIR, i.file))
    const size = imageSize(buf)
    return !i.file.endsWith('.jpg') || size === null || size.width > PORTRAIT_MAX_WIDTH
  })
  assert.deepEqual(big.map((i) => i.file), [], 'run `npm run fetch:images -- --offline` to shrink them')
})
