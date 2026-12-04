import { test } from 'node:test'
import assert from 'node:assert/strict'
import React, { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QuestSellWarningsPanel } from '../src/renderer/src/features/quests/QuestPlanSellWarnings'
import { useLootFilters, type LootFilterState } from '../src/renderer/src/features/quests/useLootFilters'
import type { LootFilterResult } from '../src/shared/lootFilters'
import { mountHook } from './hookHost.mts'

const ready: LootFilterResult = { status: 'ready', character: 'Mage', file: 'filter.txt', entries: [], skippedRows: 0 }

test('panel distinguishes checking, unavailable, incomplete, clear and conflicting saved filters', (t) => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'React')
  Object.defineProperty(globalThis, 'React', { configurable: true, value: React })
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'React', before)
    else Reflect.deleteProperty(globalThis, 'React')
  })
  const render = (state: LootFilterState, warnings = [] as { item: string; quests: string[] }[]) => renderToStaticMarkup(createElement(QuestSellWarningsPanel, {
    state, warnings, refresh: () => undefined, onOpenItem: () => undefined, questName: (p) => p
  }))
  assert.match(render({ status: 'loading' }), /Checking the active/)
  for (const reason of ['missing', 'invalid', 'unreadable', 'no-character'] as const) {
    const html = render({ status: 'unavailable', reason })
    assert.match(html, /Sell conflicts have not been checked/)
    assert.doesNotMatch(html, /No needed Plan items/)
  }
  assert.match(render(ready), /No needed Plan items/)
  const incomplete = render({ ...ready, skippedRows: 2 })
  assert.match(incomplete, /Incomplete check: 2 unreadable rows/)
  assert.doesNotMatch(incomplete, /No needed Plan items/)
  const conflict = render({ ...ready, skippedRows: 1 }, [{ item: 'Book', quests: ['Quest A', 'Quest B'] }])
  assert.match(conflict, /set to Sell/)
  assert.match(conflict, /Book/)
  assert.match(conflict, /Quest A, Quest B/)
  assert.match(conflict, /Incomplete check/)
})

function pending(): { promise: Promise<LootFilterResult>; resolve: (value: LootFilterResult) => void; reject: () => void } {
  let resolve!: (value: LootFilterResult) => void
  let reject!: () => void
  const promise = new Promise<LootFilterResult>((yes, no) => { resolve = yes; reject = () => no(new Error('read failed')) })
  return { promise, resolve, reject }
}

test('refresh, focus and character changes replace older reads; cleanup discards late replies', async (t) => {
  const reads: ReturnType<typeof pending>[] = []
  let changed: () => void = () => undefined
  const events = new EventTarget()
  let unsubscribed = false
  const before = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    eq: {
      lootFilters: () => { const p = pending(); reads.push(p); return p.promise },
      onCharacter: (fn: () => void) => { changed = fn; return () => { unsubscribed = true } }
    },
    addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events)
  } })
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'window', before)
    else Reflect.deleteProperty(globalThis, 'window')
  })
  const host = mountHook(useLootFilters)
  t.after(() => host.unmount())
  assert.equal(reads.length, 1)
  host.act(changed)
  reads[0].resolve({ ...ready, character: 'Old' })
  await Promise.resolve()
  assert.equal(host.render().state.status, 'loading')
  reads[1].resolve({ ...ready, character: 'New' })
  await Promise.resolve()
  assert.deepEqual(host.render().state, { ...ready, character: 'New' })
  host.act(() => events.dispatchEvent(new Event('focus')))
  host.act(() => host.value.refresh())
  reads[3].resolve(ready)
  await Promise.resolve()
  reads[2].reject()
  await Promise.resolve()
  assert.deepEqual(host.render().state, ready)
  host.act(() => host.value.refresh())
  reads[4].reject()
  await Promise.resolve()
  assert.deepEqual(host.render().state, { status: 'unavailable', reason: 'unreadable' })
  host.act(() => host.value.refresh())
  host.unmount()
  reads[5].resolve(ready)
  await Promise.resolve()
  assert.equal(unsubscribed, true)
  events.dispatchEvent(new Event('focus'))
  assert.equal(reads.length, 6)
  assert.equal(host.value.state.status, 'loading')
})
