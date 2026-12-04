import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import React, { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MAGICIAN_EPIC_GUIDE, MAGICIAN_EPIC_STAGES } from '../src/shared/epics'
import { EpicsView, EpicsTab } from '../src/renderer/src/features/epics/EpicsView'
import { VIEW_LABELS, loadStoredView } from '../src/renderer/src/appViews'

const items = MAGICIAN_EPIC_STAGES.flatMap((stage) => stage.items)

// The full leaf list is independent of the data's grouping, including both Vira subquests.
const baseNames = [
  'Power of Wind', 'Power of Fire', 'Power of Earth', 'Power of Water',
  'Torn Page of Mastery Earth', 'Torn Page of Mastery Water', 'Torn Page of Mastery Wind', 'Torn Page of Mastery Fire',
  'Torn Page of Magi’kot pg. 1', 'Torn Page of Magi’kot pg. 2', 'Torn Page of Magi’kot pg. 3',
  'Burning Embers', 'Blazing Wand', 'Torch of the Elements',
  'Crown of Elemental Mastery', 'Pegasus Feather Cloak', 'Elemental Binder',
  'Gargoyle Eye', 'Hill Giant Toes', 'Ruby', 'Shovel',
  'Cyclops Toes', 'Griffon Feathers', 'Star Ruby', 'Broom',
  'Staff of Elemental Mastery: Earth', 'Dirt of Underfoot',
  'Rain of Karana', 'Staff of Elemental Mastery: Water', 'Tears of Erollisi'
]

test('Magician reference includes every base item once, including Shovel and Broom materials', () => {
  assert.deepEqual(items.filter((i) => i.kind !== 'Quest reward').map((i) => i.name).sort(), baseNames.toSorted())
  assert.equal(new Set(items.map((i) => i.name)).size, items.length)
  assert.ok(items.every((i) => i.quantity === 1 && i.zone && i.source))
  assert.deepEqual(items.filter((i) => i.kind === 'Purchase').map((i) => i.name), ['Ruby', 'Star Ruby'])
  assert.equal(items.find((i) => i.name === 'Torch of the Elements')?.source, 'Neh’Ashiir (upper platforms)')
})

test('every material feeds exactly one later turn-in, ending in the spell rather than a direct orb reward', () => {
  const available = new Set<string>()
  const consumed = new Set<string>()
  for (const item of items) {
    if (item.kind === 'Quest reward') {
      assert.ok(item.inputs?.length)
      for (const input of item.inputs) {
        assert.ok(available.has(input), `${item.name} requires earlier item ${input}`)
        assert.ok(!consumed.has(input), `${input} must not be required twice`)
        consumed.add(input)
      }
    }
    available.add(item.name)
  }
  assert.equal(items.filter((i) => i.kind === 'Quest reward').length, 11)
  assert.deepEqual([...available].filter((name) => !consumed.has(name)), ['Spell: Summon Orb'])
  assert.deepEqual(items.at(-1)?.inputs, ['Element of Fire', 'Element of Wind', 'Element of Earth', 'Element of Water'])
  assert.equal(items.find((i) => i.name === 'Shovel of Ponz')?.source, 'Vira')
  assert.equal(items.find((i) => i.name === 'Broom of Trilon')?.source, 'Vira')
})

test('Epics renders source attribution, EQL qualification and the complete item reference', (t) => {
  // The Node test tsconfig uses classic JSX; Vite uses the automatic runtime.
  const before = Object.getOwnPropertyDescriptor(globalThis, 'React')
  Object.defineProperty(globalThis, 'React', { configurable: true, value: React })
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'React', before)
    else Reflect.deleteProperty(globalThis, 'React')
  })
  const html = renderToStaticMarkup(createElement(EpicsView))
  assert.match(html, /Magician 1.0 \/ Orb of Mastery/)
  assert.match(html, /EQL differences have not yet been verified/)
  assert.ok(html.includes(`href="${MAGICIAN_EPIC_GUIDE}"`))
  assert.match(html, /target="_blank" rel="noreferrer"/)
  assert.equal((html.match(/<li\b/g) ?? []).length, 41)
  assert.equal((html.match(/Turn in together:/g) ?? []).length, 11)
  for (const item of items) assert.ok(html.includes(item.name), item.name)
  assert.equal(EpicsTab({ view: 'quests' }), null)
  assert.ok(EpicsTab({ view: 'epics' }))
})

test('Epics is a restorable destination beside Quests and is lazily mounted by App', () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => 'epics' } })
  try {
    assert.equal(loadStoredView(), 'epics')
    assert.equal(VIEW_LABELS.epics, 'Epics')
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
  const nav = readFileSync(new URL('../src/renderer/src/components/NavDrawer.tsx', import.meta.url), 'utf8')
  assert.match(nav, /view: 'quests'[^\n]*\n\s*\{ view: 'epics'/)
  const app = readFileSync(new URL('../src/renderer/src/App.tsx', import.meta.url), 'utf8')
  assert.match(app, /lazyTab\('epics',/)
  assert.match(app, /<EpicsTab view=\{view\} \/>/)
})
