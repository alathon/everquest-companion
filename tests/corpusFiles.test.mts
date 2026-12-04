// The corpora main reads as files on first use (src/main/data/corpusFiles.ts, efficiency review
// 2026-12-03): under the node runner nothing is registered, so each name reads its committed source
// file; a registered path wins; a corpus is parsed once and the one object is shared.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { corpusPath, readCorpus, type CorpusName } from '../src/main/data/corpusFiles'
import { heldClickySpells, heldProcSpells } from '../src/main/itemLookup'

const ROOT = join(import.meta.dirname, '..')

/** Each corpus name and the committed file it stands for: the files corpusAssets.ts hands the build. */
const FILES: Record<CorpusName, string> = {
  items: 'src/main/data/items.json',
  mobs: 'src/renderer/src/data/eqlegends/mobs.json',
  resistBaseline: 'src/main/data/resistBaseline.json',
  messageOverlayBaseline: 'src/main/data/messageOverlay.baseline.json',
  pageEra: 'src/main/data/pageEra.json'
}

test('unregistered, every corpus name resolves to its committed source file', () => {
  for (const [name, file] of Object.entries(FILES) as [CorpusName, string][]) {
    assert.equal(corpusPath(name), join(ROOT, file), name)
  }
})

test('the bundle registers the same five names (corpusAssets.ts), one ?asset import each', () => {
  const assets = readFileSync(join(ROOT, 'src/main/data/corpusAssets.ts'), 'utf8')
  for (const [name, file] of Object.entries(FILES)) {
    const leaf = file.split('/').pop() ?? ''
    assert.match(assets, new RegExp(`import ${name} from '[^']*${leaf.replace(/\./g, '\\.')}\\?asset'`), name)
  }
  assert.match(assets, /registerCorpusFiles\(\{ items, mobs, resistBaseline, messageOverlayBaseline, pageEra \}\)/)
})

test('a corpus is parsed on first use, and every later read is the same object', () => {
  const first = readCorpus('pageEra')
  assert.deepEqual(first, JSON.parse(readFileSync(join(ROOT, FILES.pageEra), 'utf8')))
  assert.equal(readCorpus('pageEra'), first)
})

test('with nothing held, the held catalogs are empty, as their own loops would make them', () => {
  assert.equal(heldProcSpells({}).size, 0)
  assert.equal(heldClickySpells({}).size, 0)
  assert.equal(heldProcSpells({ 'rusty dagger': 0 }).size, 0)
})
