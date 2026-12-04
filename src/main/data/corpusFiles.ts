// corpusFiles.ts — the big committed corpora as FILES, read and parsed on first use.
//
// WHY (efficiency review 2026-12-03, "Main inlines 17.6-18.4 MB of JSON"; first recorded 10-20 #8).
// An ES `import` of a JSON file is inlined into main's bundle as a `JSON.parse("…")` that runs at
// module evaluation, before `ready`, whether or not this launch ever asks the corpus anything. Items
// alone was 10 MB of bundle text, and V8 keeps a script's source alive beside the parsed objects.
// Measured on the 2026-12-03 tree (the inlined statements alone, node): ~190-210 ms and ~100 MB
// of heap before the window. A file read on first use costs its parse once, when a reader asks.
//
// HOW THE PATH IS FOUND, two ways and only two:
//   * IN THE BUNDLE, `corpusAssets.ts` (imported at the top of index.ts) hands over the copies
//     electron-vite's `?asset` pipeline emitted beside the bundle (`out/main/chunks/<name>-<hash>.json`,
//     inside the asar in a packaged build, which `readFileSync` reads like a folder).
//   * UNDER THE NODE TEST RUNNER (and the scripts), nothing is registered and the committed source
//     file is read: tsx runs this tree as CommonJS, so `__dirname` is this folder.
// A corpus the bundle forgot to register therefore fails loudly at its first read (ENOENT on a path
// under out/main), never silently with an empty answer.
//
// The parsed object is held for the process's lifetime, as the inlined one was: every reader of a
// corpus shares one copy, exactly as they shared the one import before.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** The corpora main reads as files. A name here is a file below; add both together. */
export type CorpusName = 'items' | 'mobs' | 'resistBaseline' | 'messageOverlayBaseline' | 'pageEra'

/** Each corpus's committed file, relative to this folder (the source tree's layout). */
const SOURCE: Readonly<Record<CorpusName, string>> = {
  items: 'items.json',
  mobs: '../../renderer/src/data/eqlegends/mobs.json',
  resistBaseline: 'resistBaseline.json',
  messageOverlayBaseline: 'messageOverlay.baseline.json',
  pageEra: 'pageEra.json'
}

const registered = new Map<CorpusName, string>()
const held = new Map<CorpusName, unknown>()

/** The bundle's emitted copies (corpusAssets.ts). Called once, before any read. */
export function registerCorpusFiles(paths: Readonly<Record<CorpusName, string>>): void {
  for (const [name, path] of Object.entries(paths) as [CorpusName, string][]) registered.set(name, path)
}

/** Where `name` is read from: the bundle's copy when registered, else the committed source. */
export function corpusPath(name: CorpusName): string {
  return registered.get(name) ?? join(__dirname, SOURCE[name])
}

/**
 * The corpus, parsed on the first ask and held after. Typed by the caller, as the `import` was
 * (every reader already cast the inlined JSON through `unknown` to its own file type).
 */
export function readCorpus(name: CorpusName): unknown {
  if (!held.has(name)) held.set(name, JSON.parse(readFileSync(corpusPath(name), 'utf8')))
  return held.get(name)
}
