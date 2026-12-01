// THE SPELL SET OVERLAY'S SHARED STORAGE, read across the gap between first read and listener
// (fork #13; overlay/useSpellSetOverlaySets.ts, features/spells/useSpellSetShowRanks.ts).
//
// Found on screen by tests/e2e/spell-sets.e2e.mts (2026-11-30): the main window wrote the sets the
// moment the overlay opened, the write landed after the overlay's first read and before its effect
// added the `storage` listener, and the overlay sat at "Waiting for the spell list" although its own
// storage held the sets. Here the stub's storage changes between the render's read and the effect,
// which is exactly that gap; the hooks run for real through tests/hookHost.mts.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mountHook } from './hookHost.mjs'
import { SPELL_SET_OVERLAY_KEY, SPELL_SET_OVERLAY_RANKS_KEY, spellSetOverlayPayload } from '../src/shared/spellSetOverlay'
import { useSpellSetOverlaySets } from '../src/renderer/src/overlay/useSpellSetOverlaySets'
import { useSpellSetShowRanks } from '../src/renderer/src/features/spells/useSpellSetShowRanks'

/** A storage whose value can be changed behind the hook's back, and a window that only listens. */
function stubBrowser(): { store: Map<string, string>; listeners: Set<unknown> } {
  const store = new Map<string, string>()
  const listeners = new Set<unknown>()
  const g = globalThis as { localStorage?: unknown; window?: unknown }
  g.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v)
  }
  g.window = {
    addEventListener: (_t: string, l: unknown) => listeners.add(l),
    removeEventListener: (_t: string, l: unknown) => listeners.delete(l)
  }
  return { store, listeners }
}

const PAYLOAD = JSON.stringify(
  spellSetOverlayPayload(['CLR'], 50, [{ kind: 'heal', label: 'Heals', gemCount: 14, gems: [{ name: 'Complete Healing', level: 39, line: undefined, why: 'heal #1' }], more: 0 }] as never)
)

test('the overlay\'s sets: a write that lands before the listener is still shown', () => {
  const { store, listeners } = stubBrowser()
  let rendered = 0
  const host = mountHook(() => {
    const payload = useSpellSetOverlaySets()
    // The main window's first write, after this render's read and before the effect runs.
    if (rendered++ === 0) store.set(SPELL_SET_OVERLAY_KEY, PAYLOAD)
    return payload
  })
  assert.equal(listeners.size, 1)
  assert.equal(host.value.loaded, true, 'the overlay must not wait for a second write')
  assert.deepEqual(host.value.sets.heal.gems.map((g) => g.name), ['Complete Healing'])
  host.unmount()
  assert.equal(listeners.size, 0)
})

test('the Show ranks setting: a change that lands before the listener is still followed', () => {
  const { store } = stubBrowser()
  let rendered = 0
  const host = mountHook(() => {
    const [show] = useSpellSetShowRanks()
    if (rendered++ === 0) store.set(SPELL_SET_OVERLAY_RANKS_KEY, 'off')
    return show
  })
  assert.equal(host.value, false)
  host.unmount()
})
