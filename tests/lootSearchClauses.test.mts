import test from 'node:test'
import assert from 'node:assert/strict'
import React, { createElement } from 'react'
import { EMPTY_TERM_SEARCH, MAX_SEARCH_TERMS, addTerms, matchWords, searchWords, type MatchMode, type TermSearch } from '../src/shared/searchTerms'
import { lootSearchFromTab, lootSearchLabel, lootSearchView, lootTermSearch, normalizeLootSavedSearch, withTermSearch } from '../src/shared/lootSavedSearch'
import { buildOwnedRows, showsInvOnly } from '../src/renderer/src/features/loot/ownedItems'
import { filterKeyedLoot } from '../src/renderer/src/features/loot/lootFilter'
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

test('the flat ledger (filterLootEvents): any or all on the lowercased itemKey, beside the Sky switch, newest first', () => {
  const keyed = names.map((item, ts) => ({ item, ts, itemKey: item.toLowerCase(), countKey: item.toLowerCase() }))
  const isQuestItem = (k: string): boolean => k === 'bone chips' || k === 'mote of fire'
  const filter = (words: string[], mode: MatchMode, questOnly = false): string[] =>
    filterKeyedLoot({ keyed, questOnly, match: matchWords(words, mode), isQuestItem }).map((e) => e.item)
  assert.deepEqual(filter(['MOTE', 'fragment'], 'any'), [names[2], names[1], names[0]])
  assert.deepEqual(filter(['mote', 'Fragment'], 'all'), [names[2]])
  assert.deepEqual(filter([], 'all'), [...names].reverse(), 'no search: every row')
  assert.deepEqual(filter(['bone', 'mote'], 'any', true), ['Bone Chips', 'Mote of Fire'], 'the Sky switch still applies')
  const row = { item: 'Mote of Fire', ts: 9, itemKey: 'a key, not the name', countKey: 'k' }
  assert.equal(filterKeyedLoot({ keyed: [row], questOnly: false, match: matchWords(['KEY, NOT'], 'any'), isQuestItem }).length, 1, 'it reads the precomputed key')
})

test('a stored search keeps at most 8 chips, each a string cut to 80 characters, no repeats', () => {
  const long = 'x'.repeat(120)
  const saved = normalizeLootSavedSearch({ terms: [long, 'Mote', 'mote', ...Array.from({ length: 20 }, (_v, i) => `w${String(i)}`)], mode: 'all' })
  assert.equal(saved.terms?.length, MAX_SEARCH_TERMS)
  assert.equal(saved.terms?.[0], 'x'.repeat(80))
  assert.deepEqual(saved.terms?.slice(1, 3), ['Mote', 'w0'])
  assert.equal(normalizeLootSavedSearch({ terms: 'mote', mode: 'all' }).terms, undefined, 'not a list: no chips, and no mode with them')
})

test('the widget form: its item words as the box holds them, and back; no chips keeps the old shape', () => {
  const legacy = normalizeLootSavedSearch({ item: 'mote', zone: 'Befallen' })
  assert.deepEqual(lootTermSearch(legacy), { terms: [], text: 'mote', mode: 'any' })
  const chipped = withTermSearch(legacy, { terms: ['fragment'], text: 'mote', mode: 'all' })
  assert.deepEqual(chipped, { ...legacy, terms: ['fragment'], mode: 'all' })
  assert.deepEqual(lootTermSearch(chipped), { terms: ['fragment'], text: 'mote', mode: 'all' })
  assert.deepEqual(withTermSearch(chipped, { terms: [], text: 'mote', mode: 'all' }), legacy, 'the last chip removed: no terms, no mode')
})

test('the chip box: Enter or a comma makes a chip, x or Backspace takes one off, clear empties it; 8 at most', async () => {
  const { chipsChanged, typedInto } = await import('../src/renderer/src/components/ChipTermSearch')
  const box = (terms: string[], text: string): TermSearch => ({ terms, text, mode: 'all' })
  assert.deepEqual(typedInto(box([], ''), 'mote'), box([], 'mote'), 'typing alone makes no chip')
  assert.deepEqual(typedInto(box([], 'mote'), 'mote,'), box(['mote'], ''))
  assert.deepEqual(typedInto(box(['mote'], ''), 'fragment, shard, gem'), box(['mote', 'fragment', 'shard'], 'gem'), 'a paste: the last word stays typed')
  assert.deepEqual(chipsChanged(box(['mote'], ' fragment '), ['mote', ' fragment '], 'createOption'), box(['mote', 'fragment'], ''))
  assert.deepEqual(chipsChanged(box(['mote'], 'MOTE'), ['mote', 'MOTE'], 'createOption'), box(['mote'], ''), 'a repeat only empties the box')
  assert.deepEqual(chipsChanged(box(['mote', 'shard'], 'gem'), ['shard'], 'removeOption'), box(['shard'], 'gem'), 'the typed text stays')
  assert.deepEqual(chipsChanged(box(['mote'], 'gem'), [], 'clear'), box([], ''))
  const full = box(Array.from({ length: MAX_SEARCH_TERMS }, (_v, i) => `w${String(i)}`), 'gem')
  assert.equal(chipsChanged(full, [...full.terms, 'gem'], 'createOption'), full, 'at the cap Enter keeps the text typed')
  assert.deepEqual(typedInto(full, 'gem,'), { ...full, text: 'gem,' }, 'and a comma is only a character')
})

test('the chip box draws: one word is a plain box; chips, then Any / All from the second word', async (t) => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'React')
  Object.defineProperty(globalThis, 'React', { configurable: true, value: React })
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'React', before)
    else Reflect.deleteProperty(globalThis, 'React')
  })
  const { renderToStaticMarkup } = await import('react-dom/server')
  const { ChipTermSearch } = await import('../src/renderer/src/components/ChipTermSearch')
  const draw = (value: TermSearch, placeholder?: string): string =>
    renderToStaticMarkup(createElement(ChipTermSearch, { value, onChange: () => undefined, label: 'Search looted item', placeholder, maxLength: 80, testId: 'loot-search' }))
  const one = draw({ terms: [], text: 'mote', mode: 'any' })
  assert.match(one, /Search looted item/)
  assert.match(one, /value="mote"/)
  assert.match(one, /maxLength="80"/)
  assert.match(one, /data-testid="loot-search"/)
  assert.match(draw(EMPTY_TERM_SEARCH), /placeholder="Enter adds a condition"/)
  assert.doesNotMatch(one, /MuiChip-label/, 'one word: no chip')
  assert.doesNotMatch(one, /loot-search-mode/, 'and no switch')
  assert.doesNotMatch(draw({ terms: ['fragment'], text: ' ', mode: 'any' }), /loot-search-mode/, 'a chip and a blank box is still one word')
  const two = draw({ terms: ['fragment'], text: 'mote', mode: 'all' })
  assert.match(two, /MuiChip-label[^>]*>fragment</)
  assert.match(two, /data-testid="loot-search-mode"/)
  assert.match(two, /value="any" aria-pressed="false" title="Match any condition">Any</)
  assert.match(two, /value="all" aria-pressed="true" title="Match all conditions">All</)
  assert.match(draw(EMPTY_TERM_SEARCH, 'Part of an item name, or blank for any'), /placeholder="Part of an item name, or blank for any"/)
  assert.match(draw({ terms: ['fragment'], text: '', mode: 'any' }, 'Part of an item name'), /placeholder="Enter adds another condition"/)
  assert.match(draw({ terms: Array.from({ length: MAX_SEARCH_TERMS }, (_v, i) => `w${String(i)}`), text: '', mode: 'any' }), /placeholder="8 conditions at most"/)
})
