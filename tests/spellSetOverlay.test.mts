// The Spell set overlay, beta (owner, 2026-11-29, fork #13: "make this weird overlay spell thing for
// that guy as in beta also"): what the main window writes (spellSetOverlayPayload, from the Lines
// tab's own suggested sets) and what the overlay reads back (parseSpellSetOverlay), its kind pick,
// and that the on/off list names it beta, off by default.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { SuggestedSet } from '../src/shared/spellSetSuggest'
import {
  EMPTY_SPELL_SET_OVERLAY,
  parseSpellSetOverlay,
  parseSpellSetOverlayKind,
  parseSpellSetOverlayRanks,
  spellSetOverlayPayload
} from '../src/shared/spellSetOverlay'
import { OVERLAY_KIND_LABEL } from '../src/shared/overlayLabels'
import { OVERLAY_KINDS } from '../src/shared/types'

const heal: SuggestedSet = {
  kind: 'heal',
  label: 'Heals',
  gemCount: 14,
  more: 0,
  unseen: 1,
  gems: [
    { name: 'Healing', iconId: 12, level: 14, classes: ['CLR'], why: 'best heal', line: 'Heal', seen: true },
    { name: 'Light Healing', level: 4, classes: ['CLR'], why: 'second', seen: false }
  ]
}

test('the payload carries each gem as the overlay draws it: name, icon, level, and only an unseen mark', () => {
  const p = spellSetOverlayPayload(['CLR', 'SHM'], 20, [heal])
  assert.equal(p.loaded, true)
  assert.equal(p.classes, 'CLR/SHM')
  assert.equal(p.level, 20)
  assert.deepEqual(p.sets.heal, {
    gemCount: 14,
    gems: [
      { name: 'Healing', iconId: 12, level: 14 },
      { name: 'Light Healing', level: 4, seen: false }
    ]
  })
  // a kind not worked out is an empty set, never missing
  assert.deepEqual(p.sets.buff, { gems: [], gemCount: 0 })
  assert.deepEqual(p.sets.damage, { gems: [], gemCount: 0 })
})

test('no classes: loaded, with no class label and empty sets', () => {
  const p = spellSetOverlayPayload([], 30, [])
  assert.equal(p.loaded, true)
  assert.equal(p.classes, '')
  assert.equal(p.sets.buff.gems.length, 0)
})

test('what is written reads back the same', () => {
  const p = spellSetOverlayPayload(['CLR'], 20, [heal])
  assert.deepEqual(parseSpellSetOverlay(JSON.stringify(p)), p)
})

test('unreadable storage is the empty payload, and bad gems are dropped', () => {
  assert.deepEqual(parseSpellSetOverlay(null), EMPTY_SPELL_SET_OVERLAY)
  assert.deepEqual(parseSpellSetOverlay('{not json'), EMPTY_SPELL_SET_OVERLAY)
  assert.deepEqual(parseSpellSetOverlay('7'), EMPTY_SPELL_SET_OVERLAY)
  const p = parseSpellSetOverlay(JSON.stringify({ loaded: true, classes: 'WIZ', level: 12, sets: { damage: { gemCount: 2, gems: [{ name: '' }, 5, { name: 'Shock of Fire', level: 'x' }] } } }))
  assert.deepEqual(p.sets.damage, { gemCount: 2, gems: [{ name: 'Shock of Fire', level: 0 }] })
  assert.deepEqual(p.sets.buff, { gems: [], gemCount: 0 })
})

test('the kind pick reads Buffs unless Heals or Damage was stored', () => {
  assert.equal(parseSpellSetOverlayKind(null), 'buff')
  assert.equal(parseSpellSetOverlayKind('heal'), 'heal')
  assert.equal(parseSpellSetOverlayKind('damage'), 'damage')
  assert.equal(parseSpellSetOverlayKind('nonsense'), 'buff')
})

test('the overlay is a kind of its own, and its on/off row says beta', () => {
  assert.ok(OVERLAY_KINDS.includes('spellSet'))
  assert.match(OVERLAY_KIND_LABEL.spellSet, /beta/i)
})

test('the seen rank rides the payload above base, and the Undead box with it (owner, 2026-11-30)', () => {
  const damage: SuggestedSet = {
    kind: 'damage',
    label: 'Damage',
    gemCount: 14,
    more: 0,
    gems: [
      { name: 'Ice Shock', level: 34, classes: ['WIZ'], why: 'DD #1, rank IV seen', rank: 4 },
      { name: 'Banish Undead', level: 44, classes: ['CLR'], why: 'DD #2, undead only', rank: 0 }
    ]
  }
  const p = spellSetOverlayPayload(['WIZ'], 40, [damage], true)
  assert.deepEqual(p.sets.damage.gems, [
    { name: 'Ice Shock', level: 34, rank: 4 },
    { name: 'Banish Undead', level: 44 }
  ])
  assert.equal(p.undead, true)
  assert.deepEqual(parseSpellSetOverlay(JSON.stringify(p)), p)
  // the box off is not written at all
  assert.equal('undead' in spellSetOverlayPayload(['WIZ'], 40, [damage]), false)
})

test('ranks are shown unless the setting stored off', () => {
  assert.equal(parseSpellSetOverlayRanks(null), true)
  assert.equal(parseSpellSetOverlayRanks('on'), true)
  assert.equal(parseSpellSetOverlayRanks('off'), false)
})
