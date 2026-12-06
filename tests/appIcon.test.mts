// appIcon.test.mts — the logo's icon files carry the frames each place asks Windows for.
//
// scripts/gen-icon.mts writes them from build/logo/*.svg (owner, 2026-12-05: the Waypoint Compass,
// with its own multi-size tray icon so 125% and 150% displays get a 20 or 24 px drawing instead of
// a blurred 16). Electron hands Windows the .ico PATH and Windows picks the frame for the size it
// needs, so a missing frame is a blurred icon no code would ever report. Read straight from the
// committed files: the ICO directory is 6 bytes plus 16 per frame.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

interface Frame {
  readonly size: number
  /** 'png' or 'bmp' (a BITMAPINFOHEADER, 40 bytes). */
  readonly kind: string
}

function frames(path: string): Frame[] {
  const buf = readFileSync(path)
  assert.equal(buf.readUInt16LE(0), 0, `${path}: reserved`)
  assert.equal(buf.readUInt16LE(2), 1, `${path}: an icon, not a cursor`)
  const out: Frame[] = []
  for (let i = 0; i < buf.readUInt16LE(4); i++) {
    const e = 6 + i * 16
    const size = buf[e] === 0 ? 256 : buf[e]
    const at = buf.readUInt32LE(e + 12)
    assert.ok(at + buf.readUInt32LE(e + 8) <= buf.length, `${path}: frame ${String(size)} inside the file`)
    const png = buf.readUInt32BE(at) === 0x89504e47
    if (!png) assert.equal(buf.readUInt32LE(at), 40, `${path}: frame ${String(size)} is a PNG or a bitmap`)
    out.push({ size, kind: png ? 'png' : 'bmp' })
  }
  return out
}

const sizes = (path: string): number[] => frames(path).map((f) => f.size).sort((a, b) => a - b)

test('the tray icon has a frame for each display scale: 100%, 125%, 150%, 200%', () => {
  const have = sizes('build/tray.ico')
  for (const s of [16, 20, 24, 32]) assert.ok(have.includes(s), `tray.ico lacks ${String(s)} px (has ${have.join('/')})`)
})

test('the app icon (exe, installer, shortcuts, main window) runs from 16 to 256 px', () => {
  const have = sizes('build/icon.ico')
  for (const s of [16, 20, 24, 32, 40, 48, 256]) assert.ok(have.includes(s), `icon.ico lacks ${String(s)} px (has ${have.join('/')})`)
})

test('small frames are plain bitmaps, the form every Windows reader takes', () => {
  for (const path of ['build/icon.ico', 'build/tray.ico', 'site/assets/favicon.ico']) {
    for (const f of frames(path).filter((x) => x.size <= 48)) assert.equal(f.kind, 'bmp', `${path} ${String(f.size)} px`)
  }
})

test('the tray and the main window are handed the .ico path, never a picture resized to 16', () => {
  const tray = readFileSync('src/main/tray.ts', 'utf8')
  assert.match(tray, /import trayIconAsset from '\.\.\/\.\.\/build\/tray\.ico\?asset'/)
  assert.match(tray, /new Tray\(trayIconAsset\)/)
  assert.doesNotMatch(tray, /import \{[^}]*\bnativeImage\b[^}]*\} from 'electron'/, 'no picture is made to resize')
  const windows = readFileSync('src/main/windows.ts', 'utf8')
  assert.match(windows, /import appIconAsset from '\.\.\/\.\.\/build\/icon\.ico\?asset'/)
  assert.match(windows, /icon: appIconAsset,/)
  assert.match(readFileSync('electron-builder.yml', 'utf8'), /^ {2}icon: build\/icon\.ico\r?$/m)
})
