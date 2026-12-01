// THE SPELL SETS TAB, FILL AND THE OVERLAY SUGGEST FOR ONE LEVEL AND ONE GROUP (fork #13;
// src/renderer/src/features/spells/spellSetLevel.ts and spellSetParty.ts, read by
// useSpellSetSuggestInputs.ts). Before 2026-11-30 the overlay capped a typed level and the tab and
// Fill did not, and only the tab solved Buffs with the group.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mountHook } from './hookHost.mjs'
import { spellSetLevel } from '../src/renderer/src/features/spells/spellSetLevel'
import { setLoadoutParty, useLoadoutParty } from '../src/renderer/src/features/spells/spellSetParty'

test('the level: typed, else the log\'s, else the cap', () => {
  assert.equal(spellSetLevel(23, 40, 50), 23, 'a typed level wins over the log')
  assert.equal(spellSetLevel(null, 40, 50), 40, 'no typed level follows the log')
  assert.equal(spellSetLevel(null, undefined, 50), 50, 'no log level reads the cap')
})

test('the level: never above today\'s cap, never below 1', () => {
  // Typed at 53 while Kunark was ticked, then Preferences > Expansions set back to the classic cap.
  assert.equal(spellSetLevel(53, 40, 50), 50, 'a typed level above the cap reads as the cap')
  assert.equal(spellSetLevel(null, 55, 50), 50, 'a log level above the cap reads as the cap')
  assert.equal(spellSetLevel(53, 40, 55), 53, 'under a raised cap the same typed level stands')
  assert.equal(spellSetLevel(null, 0, 50), 1)
})

test('the group: one value for the window, so every reader solves Buffs with the same one', () => {
  const store = new Map<string, string>([['eq.spells.party', JSON.stringify([{ name: 'Copp', classes: ['SHM'] }])]])
  ;(globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v)
  }
  const tab = mountHook(() => useLoadoutParty())
  const overlay = mountHook(() => useLoadoutParty())
  assert.deepEqual(tab.value.map((m) => m.name), ['Copp'], 'the stored group is read')
  assert.equal(tab.value, overlay.value, 'both readers hold the same group')
  tab.act(() => setLoadoutParty([{ name: 'Malkil', classes: ['ENC'] }]))
  overlay.render()
  assert.deepEqual(overlay.value.map((m) => m.name), ['Malkil'], 'an edit on the tab reaches the other reader')
  assert.deepEqual(JSON.parse(store.get('eq.spells.party') ?? '[]'), [{ name: 'Malkil', classes: ['ENC'] }], 'and is kept')
  tab.unmount()
  overlay.unmount()
})
