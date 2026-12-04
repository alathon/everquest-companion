// corpusAssets.ts — the BUNDLE'S half of corpusFiles.ts: hand electron-vite each corpus file as an
// `?asset`, so the build copies it beside main (`out/main/chunks/<name>-<hash>.json`) and this
// module learns the path it will be at, then register those paths with the reader.
//
// BUNDLE ONLY. `?asset` exists only inside the electron-vite build, so nothing a node test or a
// script imports may import this file; index.ts imports it, near the top, so the paths are in
// before any module could read a corpus. (Every reader reads on first use, after evaluation, but
// the order costs nothing and removes the question.)

import { registerCorpusFiles } from './corpusFiles'
import items from './items.json?asset'
import mobs from '../../renderer/src/data/eqlegends/mobs.json?asset'
import resistBaseline from './resistBaseline.json?asset'
import messageOverlayBaseline from './messageOverlay.baseline.json?asset'
import pageEra from './pageEra.json?asset'

registerCorpusFiles({ items, mobs, resistBaseline, messageOverlayBaseline, pageEra })
