// scripts/vite/questPackPlugin.ts — the Quests tab's three data files, packed as the renderer bundle
// takes them in (plan D19: readable in the repo, packed in the build).
//
// The committed files are name-based JSON a person can read and diff. A build does not ship them as
// they are: when the renderer imports one, this plugin hands the bundler its PACKED form instead
// (src/shared/quests/questPackCodec.ts: name tables and tuples), still JSON, which Vite's own JSON
// handling then turns into the chunk as it would any other. The tab reads either form through
// `loadQuestPack`, so nothing else knows.
//
//   * `enforce: 'pre'`: it must see the file's text before the JSON plugin does.
//   * By file path, whatever imports it: the tab's dynamic `import()` chunks included.
//   * The dev server runs it too. Plain or packed, the loader takes both.
//   * No compression, ever: the installer compresses, and a packed file must stay `JSON.parse`-able.
//   * Never written to disk: a packed file is a build product, not a source.
//
// The e2e bundle (tests/e2e/build.mts) is built by `electron-vite build` with this same config, so
// it ships the packed form as well.

import type { Plugin } from 'vite'
import { packDetails, packItems, packNpcs } from '../../src/shared/quests/questPackCodec'

const DATA_DIR = '/src/renderer/src/data/eqlegends/'

/** Each file's packer, by file name. */
const PACKERS: Record<string, (plain: never) => unknown> = {
  'questDetails.json': packDetails,
  'questItems.json': packItems,
  'questNpcs.json': packNpcs
}

/** The file's name when `id` is one of the three (any drive, any slash, any `?query`), else undefined. */
export function questPackFileOf(id: string): string | undefined {
  const path = id.replace(/\\/g, '/').replace(/[?#].*$/, '')
  const at = path.lastIndexOf(DATA_DIR)
  const name = at < 0 ? '' : path.slice(at + DATA_DIR.length)
  return name in PACKERS ? name : undefined
}

/** The packed JSON text for one of the three files, or null for any other module (left as it is). */
export function packQuestFile(id: string, code: string): string | null {
  const name = questPackFileOf(id)
  if (name === undefined) return null
  const plain: unknown = JSON.parse(code)
  // Already packed (a second pass over the same module): leave it.
  if (typeof (plain as { v?: unknown }).v === 'number') return null
  return JSON.stringify(PACKERS[name](plain as never))
}

export function questPackPlugin(): Plugin {
  return {
    name: 'eq-quest-pack',
    enforce: 'pre',
    transform(code, id) {
      const packed = packQuestFile(id, code)
      return packed === null ? null : { code: packed, map: null }
    }
  }
}
