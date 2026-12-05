import test from 'node:test'
import assert from 'node:assert/strict'
import { MAX_SEARCH_TERMS, addTerms, matchWords, searchWords, type MatchMode } from '../src/shared/searchTerms'
import { lootSearchFromTab, lootSearchLabel, lootSearchView, normalizeLootSavedSearch } from '../src/shared/lootSavedSearch'
import { buildOwnedRows, showsInvOnly } from '../src/renderer/src/features/loot/ownedItems'
import type { InventoryRow } from '../src/renderer/src/features/inventory/reconcile'

const names = ['Mote of Fire', 'Fragment of Fire', 'Fire Mote Fragment', 'Bone Chips']
const history = names.map((item, ts) => ({ item, ts, count: ts + 1, zone: 'Befallen' }))
/** A search box's words as a test over names as written (the callers hold lowercased keys). */
const matcher = (text: string, terms: readonly string[] = [], mode: MatchMode = 'any') => {
  const match = matchWords(searchWords({ terms, text }), mode)
  return (name: string): boolean => match === null || match(name.toLowerCase())
}

test('literal clauses combine with OR or AND, ignore blanks, and fold case', () => {
  assert.deepEqual(names.filter(matcher(' MOTE ', ['fragment', ' '], 'any')), names.slice(0, 3))
  assert.deepEqual(names.filter(matcher('mote', ['FRAGMENT'], 'all')), [names[2]])
  for (const mode of ['any', 'all'] as const) assert.equal(matchWords(searchWords({ terms: ['', ' '], text: ' ' }), mode), null, 'no words: no test, so no filtering pass')
  assert.equal(matcher('mote OR fragment')('Mote of Fire'), false)
  assert.equal(matcher('[fire].*')('Fire'), false)
  assert.equal(matcher('[fire].*')('Literal [FIRE].* item'), true)
})

test('the words are the chips, then the text in the box; a chip is added once, trimmed, at most 8', () => {
  assert.deepEqual(searchWords({ terms: [' mote ', ''], text: ' fragment ' }), ['mote', 'fragment'])
  assert.deepEqual(addTerms(['Mote'], [' fragment ', 'MOTE', '', 'shard']), ['Mote', 'fragment', 'shard'])
  const many = Array.from({ length: 12 }, (_v, i) => `w${String(i)}`)
  assert.deepEqual(addTerms([], many), many.slice(0, MAX_SEARCH_TERMS))
  assert.equal(MAX_SEARCH_TERMS, 8)
})

test('pinning and saved settings retain clauses and mode alongside legacy item and zone', () => {
  const pinned = lootSearchFromTab({ query: ' mote ', terms: ['fragment'], mode: 'all', zoneName: 'Befallen' })
  const saved = normalizeLootSavedSearch(JSON.parse(JSON.stringify(pinned)))
  assert.equal(saved.item, 'mote')
  assert.deepEqual(saved.terms, ['fragment'])
  assert.equal(saved.mode, 'all')
  assert.equal(lootSearchLabel(saved), 'Loot: fragment AND mote in Befallen', 'the chips, then the text, as the box shows them')
  assert.equal(lootSearchLabel({ ...saved, mode: 'any' }), 'Loot: fragment OR mote in Befallen')
  assert.deepEqual(lootSearchView(history, saved).rows.map((r) => r.item), [names[2]])
  assert.equal(lootSearchView(history, { ...saved, mode: 'any' }).looted, 6)
  const legacy = normalizeLootSavedSearch({ item: 'mote' })
  assert.equal(legacy.terms, undefined)
  assert.deepEqual(lootSearchView(history, legacy).rows.map((r) => r.item), [names[2], names[0]])
  const stored = { title: '', item: 'mote', zone: 'Befallen', mob: '', rows: 5 }
  assert.deepEqual(normalizeLootSavedSearch(stored), stored, 'a search saved before chips loads unchanged, no new fields')
  assert.deepEqual(lootSearchFromTab({ query: 'mote', zoneName: null }), { ...stored, zone: '' }, 'and a one-word pin stores the same shape')
})

test('stored malformed clauses are ignored safely and only extra clauses activate inventory search', () => {
  const saved = normalizeLootSavedSearch({ item: '', terms: [null, 3, 'fragment'], mode: 'bad' })
  assert.deepEqual(saved.terms, ['fragment'])
  assert.equal(saved.mode, 'any')
  assert.equal(showsInvOnly(false, matchWords(searchWords({ terms: ['fragment'], text: '' }), 'any')), true)
  assert.equal(showsInvOnly(false, matchWords(searchWords({ terms: [''], text: ' ' }), 'any')), false)
  const source = names.map((name) => ({ name, key: name.toLowerCase(), inv: 2 }) as InventoryRow)
  const search = { source, questOnly: false, match: matchWords(['fragment'], 'any'), isQuestItem: () => false }
  assert.deepEqual(buildOwnedRows(search).map((r) => r.item), [names[1], names[2]])
  assert.deepEqual(buildOwnedRows({ ...search, match: matchWords(['fragment', 'mote'], 'all') }).map((r) => r.item), [names[2]])
  assert.deepEqual(buildOwnedRows({ ...search, questOnly: true }).map((r) => r.item), [])
  assert.deepEqual(buildOwnedRows({ ...search, match: null }).map((r) => r.item), names, 'no search: every row, no pass')
})

test('a stored search keeps at most 8 chips, each a string cut to 80 characters, no repeats', () => {
  const long = 'x'.repeat(120)
  const saved = normalizeLootSavedSearch({ terms: [long, 'Mote', 'mote', ...Array.from({ length: 20 }, (_v, i) => `w${String(i)}`)], mode: 'all' })
  assert.equal(saved.terms?.length, MAX_SEARCH_TERMS)
  assert.equal(saved.terms?.[0], 'x'.repeat(80))
  assert.deepEqual(saved.terms?.slice(1, 3), ['Mote', 'w0'])
  assert.equal(normalizeLootSavedSearch({ terms: 'mote', mode: 'all' }).terms, undefined, 'not a list: no chips, and no mode with them')
})

test('shared editor exposes add/remove clauses, matching mode, and saved-field limits', async (t) => {
  const React = await import('react')
  const { renderToStaticMarkup } = await import('react-dom/server')
  const { LootSearchClauses } = await import('../src/renderer/src/features/loot/LootSearchClauses')
  const before = Object.getOwnPropertyDescriptor(globalThis, 'React')
  Object.defineProperty(globalThis, 'React', { configurable: true, value: React })
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'React', before)
    else Reflect.deleteProperty(globalThis, 'React')
  })
  const html = renderToStaticMarkup(React.createElement(LootSearchClauses, {
    query: 'mote', clauses: ['fragment'], mode: 'all', maxLength: 80,
    onQuery: () => undefined, onClauses: () => undefined, onMode: () => undefined
  }))
  assert.match(html, /Search looted item/)
  assert.match(html, /Add clause/)
  assert.match(html, /Remove item clause 2/)
  assert.match(html, /Match all \(AND\)/)
  assert.match(html, /maxLength="80"/i)
  assert.match(html, /value="fragment"/)
})
