import test from 'node:test'
import assert from 'node:assert/strict'
import { lootItemMatcher } from '../src/shared/lootSearch'
import { lootSearchFromTab, lootSearchLabel, lootSearchView, normalizeLootSavedSearch } from '../src/shared/lootSavedSearch'
import { buildOwnedRows, showsInvOnly } from '../src/renderer/src/features/loot/ownedItems'
import type { InventoryRow } from '../src/renderer/src/features/inventory/reconcile'

const names = ['Mote of Fire', 'Fragment of Fire', 'Fire Mote Fragment', 'Bone Chips']
const history = names.map((item, ts) => ({ item, ts, count: ts + 1, zone: 'Befallen' }))

test('literal clauses combine with OR or AND, ignore blanks, and fold case', () => {
  assert.deepEqual(names.filter(lootItemMatcher(' MOTE ', { clauses: ['fragment', ' '], mode: 'any' })), names.slice(0, 3))
  assert.deepEqual(names.filter(lootItemMatcher('mote', { clauses: ['FRAGMENT'], mode: 'all' })), [names[2]])
  for (const mode of ['any', 'all'] as const) assert.deepEqual(names.filter(lootItemMatcher(' ', { clauses: ['', ' '], mode })), names)
  assert.equal(lootItemMatcher('mote OR fragment')('Mote of Fire'), false)
  assert.equal(lootItemMatcher('[fire].*')('Fire'), false)
  assert.equal(lootItemMatcher('[fire].*')('Literal [FIRE].* item'), true)
})

test('pinning and saved settings retain clauses and mode alongside legacy item and zone', () => {
  const pinned = lootSearchFromTab({ query: ' mote ', clauses: ['fragment'], mode: 'all', zoneName: 'Befallen' })
  const saved = normalizeLootSavedSearch(JSON.parse(JSON.stringify(pinned)))
  assert.equal(saved.item, 'mote')
  assert.deepEqual(saved.clauses, ['fragment'])
  assert.equal(saved.mode, 'all')
  assert.equal(lootSearchLabel(saved), 'Loot: mote AND fragment in Befallen')
  assert.equal(lootSearchLabel({ ...saved, mode: 'any' }), 'Loot: mote OR fragment in Befallen')
  assert.deepEqual(lootSearchView(history, saved).rows.map((r) => r.item), [names[2]])
  assert.equal(lootSearchView(history, { ...saved, mode: 'any' }).looted, 6)
  const legacy = normalizeLootSavedSearch({ item: 'mote' })
  assert.equal(legacy.clauses, undefined)
  assert.deepEqual(lootSearchView(history, legacy).rows.map((r) => r.item), [names[2], names[0]])
})

test('stored malformed clauses are ignored safely and only extra clauses activate inventory search', () => {
  const saved = normalizeLootSavedSearch({ item: '', clauses: [null, 3, 'fragment'], mode: 'bad' })
  assert.deepEqual(saved.clauses, ['fragment'])
  assert.equal(saved.mode, 'any')
  assert.equal(showsInvOnly(false, '', ['fragment']), true)
  assert.equal(showsInvOnly(false, ' ', ['']), false)
  const source = names.map((name) => ({ name, key: name.toLowerCase(), inv: 2 }) as InventoryRow)
  const search = { source, questOnly: false, q: '', clauses: ['fragment'], isQuestItem: () => false }
  assert.deepEqual(buildOwnedRows(search).map((r) => r.item), [names[1], names[2]])
  assert.deepEqual(buildOwnedRows({ ...search, q: 'mote', mode: 'all' }).map((r) => r.item), [names[2]])
  assert.deepEqual(buildOwnedRows({ ...search, questOnly: true }).map((r) => r.item), [])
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
