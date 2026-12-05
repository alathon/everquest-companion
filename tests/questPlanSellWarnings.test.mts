// The Plan page's Sell box (QuestPlanSellWarnings.tsx) and its hook (useLootFilters.ts): the box
// is drawn only when there is something to warn about, and the hook asks once on mount and once on
// a character change (no focus listener, no "checking" state), keeps the last answer for the
// session, and sets nothing when an answer's key is unchanged.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import React, { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QuestSellWarningsPanel } from '../src/renderer/src/features/quests/QuestPlanSellWarnings'
import { resetLootFiltersMemo, useLootFilters } from '../src/renderer/src/features/quests/useLootFilters'
import type { LootFilterResult } from '../src/shared/lootFilters'
import { mountHook } from './hookHost.mts'

const ready: LootFilterResult = { status: 'ready', character: 'Mage@s', file: 'LF_Mage_s.ini', stamp: '1:1', sell: [], skippedRows: 0 }

test('the box is drawn only when an item is set to Sell; a skipped-rows note rides inside it', (t) => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'React')
  Object.defineProperty(globalThis, 'React', { configurable: true, value: React })
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'React', before)
    else Reflect.deleteProperty(globalThis, 'React')
  })
  const render = (warnings: { item: string; quests: string[] }[], skippedRows = 0): string =>
    renderToStaticMarkup(createElement(QuestSellWarningsPanel, {
      skippedRows, warnings, refresh: () => undefined, onOpenItem: () => undefined, questName: (p) => p
    }))
  assert.equal(render([]), '')
  assert.equal(render([], 3), '', 'unread rows alone are no warning')
  const conflict = render([{ item: 'Book', quests: ['Quest A', 'Quest B'] }], 1)
  assert.match(conflict, /sell them/)
  assert.match(conflict, /Book/)
  assert.match(conflict, /Quest A, Quest B/)
  assert.match(conflict, /1 rows of the file could not be read/)
  assert.doesNotMatch(render([{ item: 'Book', quests: ['Q'] }]), /could not be read/)
})

function pending(): { promise: Promise<LootFilterResult>; resolve: (value: LootFilterResult) => void; reject: () => void } {
  let resolve!: (value: LootFilterResult) => void
  let reject!: () => void
  const promise = new Promise<LootFilterResult>((yes, no) => { resolve = yes; reject = () => no(new Error('read failed')) })
  return { promise, resolve, reject }
}

test('one ask on mount and one per character push; no focus ask; same key sets nothing; failures keep the last answer', async (t) => {
  resetLootFiltersMemo()
  const reads: ReturnType<typeof pending>[] = []
  let changed: (c: { name: string; server: string } | null) => void = () => undefined
  const events = new EventTarget()
  let unsubscribed = false
  const before = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    eq: {
      lootFilters: () => { const p = pending(); reads.push(p); return p.promise },
      onCharacter: (fn: typeof changed) => { changed = fn; return () => { unsubscribed = true } }
    },
    addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events)
  } })
  t.after(() => {
    resetLootFiltersMemo()
    if (before) Object.defineProperty(globalThis, 'window', before)
    else Reflect.deleteProperty(globalThis, 'window')
  })
  const host = mountHook(useLootFilters)
  t.after(() => host.unmount())
  assert.equal(reads.length, 1)
  assert.equal(host.render().result, null, 'nothing drawn while the first answer is out')
  reads[0].resolve({ ...ready, sell: ['Book'] })
  await Promise.resolve()
  const first = host.render().result
  assert.deepEqual(first, { ...ready, sell: ['Book'] })

  // Focus asks nothing (the PR's focus re-read is gone).
  events.dispatchEvent(new Event('focus'))
  assert.equal(reads.length, 1)

  // The same character rebuilt: one ask, an answer with the same key keeps the object shown.
  host.act(() => changed({ name: 'Mage', server: 's' }))
  assert.equal(reads.length, 2)
  assert.equal(host.render().result, first)
  reads[1].resolve({ ...ready, sell: ['Book'] })
  await Promise.resolve()
  assert.equal(host.render().result, first, 'unchanged stamp: nothing set')

  // A failed ask keeps the last answer.
  host.act(() => host.value.refresh())
  reads[2].reject()
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(host.render().result, first)

  // Another character: the old answer drops at once, the new one arrives; a late older reply loses.
  host.act(() => changed({ name: 'Other', server: 's' }))
  assert.equal(host.render().result, null)
  host.act(() => host.value.refresh())
  reads[4].resolve({ ...ready, character: 'Other@s', stamp: '2:2' })
  await Promise.resolve()
  reads[3].resolve({ ...ready, character: 'Stale@s', stamp: '9:9' })
  await Promise.resolve()
  assert.deepEqual(host.render().result, { ...ready, character: 'Other@s', stamp: '2:2' })

  // A second mount (the Plan page shown again) starts from the session's last answer: no blank frame.
  const again = mountHook(useLootFilters)
  assert.deepEqual(again.render().result, { ...ready, character: 'Other@s', stamp: '2:2' })
  again.unmount()

  host.unmount()
  assert.equal(unsubscribed, true)
})
