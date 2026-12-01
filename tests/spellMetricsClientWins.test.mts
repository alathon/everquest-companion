// THE CLIENT'S FIGURES WIN WHERE THEY STATE THE EFFECT (src/shared/spellMetrics.ts, its JOS-396
// note; fork #13, 2026-11-30). Split from spellMetrics.test.mts at its line ceiling; R12 there pins
// the precedence on a catalog row, this file the owner's report and the exceptions.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  clientDurationTicks,
  clientHpMagnitudeAt,
  spellMetricsAt,
  type ClientHpFacts,
  type SpellMetricsInput
} from '../src/shared/spellMetrics.ts'

// ── 2026-11-30 — THE OWNER'S REPORT: "why is it talking about Sourge vvs Plague ??" ───────────
//
// The Combat set said "Older Scourge at rank IV hits harder: upgrade Plague". The page for Plague
// reads 55 a tick and 60 when cast; the game's window (and its spells_us.txt) reads 147 a tick and
// 144 when cast at 50. The rows below are invented in Plague's and Scourge's shape (rule: nothing
// from the game's file is committed); the in-game numbers they reproduce are the owner's screenshots.

const PAGE_POX: SpellMetricsInput = {
  effects: ['Increase Disease Counter by 9', 'Decrease Hitpoints by 55 per tick', 'Decrease HP when cast by 60'],
  mana: 308,
  castTimeMs: 3000,
  recastMs: 1500,
  durationMs: 78_000
}
/** 97 + level a tick, capped at 156, for 13 ticks (formula 10), and 144 once. */
const CLIENT_POX: ClientHpFacts = {
  hp: [
    { base: -97, max: 156, calc: 102, perTick: true },
    { base: -144, max: 144, calc: 100, perTick: false }
  ],
  hpDuration: { formula: 10, value: 13 }
}
const PAGE_SCOURGE: SpellMetricsInput = {
  effects: ['Increase Disease Counter by 4', 'Decrease Hitpoints by 98 per tick', 'Decrease HP when cast by 58'],
  mana: 199,
  castTimeMs: 3000,
  recastMs: 1500,
  durationMs: 72_000
}
/** 73 + level/2 a tick, capped at 98, for 12 ticks, and 58 once. */
const CLIENT_SCOURGE: ClientHpFacts = {
  hp: [
    { base: -73, max: 98, calc: 101, perTick: true },
    { base: -58, max: 58, calc: 100, perTick: false }
  ],
  hpDuration: { formula: 10, value: 12 }
}

test('C-1 the slots read what the in-game window prints at 50', () => {
  const [poxTick, poxOnce] = CLIENT_POX.hp ?? []
  const [scourgeTick, scourgeOnce] = CLIENT_SCOURGE.hp ?? []
  assert.equal(clientHpMagnitudeAt(poxTick, 50).amount, 147, '97 + 50')
  assert.equal(clientHpMagnitudeAt(poxTick, 49).amount, 146)
  assert.equal(clientHpMagnitudeAt(poxOnce, 50).amount, 144)
  assert.equal(clientHpMagnitudeAt(scourgeTick, 50).amount, 98, '73 + 50/2')
  assert.equal(clientHpMagnitudeAt(scourgeOnce, 50).amount, 58)
  // 1:18 and 1:12 in the window.
  assert.equal(clientDurationTicks({ formula: 10, value: 13 }, 50), 13)
  assert.equal(clientDurationTicks({ formula: 10, value: 12 }, 50), 12)
})

test('C-2 THE REPORT: with the client row, the newer DoT out-damages the older one', () => {
  // Before (the page alone): 55 x 13 = 715 against 98 x 12 = 1176, the backwards answer.
  assert.equal(spellMetricsAt(PAGE_POX, 50)?.damage, 715)
  assert.equal(spellMetricsAt(PAGE_SCOURGE, 50)?.damage, 1176)
  // After: 147 x 13 + 144 = 2055 against 98 x 12 + 58 = 1234, the opening hit included.
  const pox = spellMetricsAt(PAGE_POX, 50, CLIENT_POX)
  const scourge = spellMetricsAt(PAGE_SCOURGE, 50, CLIENT_SCOURGE)
  assert.equal(pox?.damage, 2055)
  assert.equal(pox?.overSec, 78)
  assert.equal(pox?.source, 'client')
  assert.equal(scourge?.damage, 1234)
  assert.ok((pox?.damage ?? 0) > (scourge?.damage ?? 0))
  // The duration is the client's too, read at the level: formula 10 at 1 is 13 ticks capped, at
  // any level; the per-second figure divides by cast + 78s.
  assert.equal(pox?.dps, 25.4)
})

test('C-3 the page keeps a spell whose slots cannot state all of it', () => {
  // A LINE THAT COUNTS ITS OWN TICKS: Blooming Heal's delayed 300 is a second spell the row
  // triggers, which the slots do not spell. The page's 90 x 4 + 300 stands.
  const bloom: SpellMetricsInput = {
    effects: ['Increase Hitpoints by 90 per tick', 'Increase Hitpoints by 300 after 4 ticks'],
    mana: 195,
    durationMs: 24_000
  }
  const bloomClient: ClientHpFacts = { hp: [{ base: 90, max: 90, calc: 103, perTick: true }], hpDuration: { formula: 7, value: 4 } }
  assert.equal(spellMetricsAt(bloom, 30, bloomClient)?.heal, 660)
  assert.equal(spellMetricsAt(bloom, 30, bloomClient)?.source, undefined)

  // A CALC THE READER DOES NOT MODEL: Splurt's growing DoT (calc 4012) would read as a one-point heal.
  const splurt: SpellMetricsInput = { effects: ['Decrease Hitpoints by 100 per tick'], durationMs: 60_000 }
  const splurtClient: ClientHpFacts = { hp: [{ base: 1, max: 0, calc: 4012, perTick: true }], hpDuration: { formula: 1, value: 16 } }
  assert.equal(spellMetricsAt(splurt, 51, splurtClient)?.damage, 1000)

  // A DURATION FORMULA THE READER DOES NOT READ, on a per-tick slot.
  const odd: ClientHpFacts = { hp: [{ base: -500, max: 0, calc: 100, perTick: true }], hpDuration: { formula: 99_999, value: 0 } }
  assert.equal(spellMetricsAt(splurt, 51, odd)?.damage, 1000)

  // A BARD SONG: the client's 2-tick duration against every song page's 3 is unmeasured.
  const song: SpellMetricsInput = { effects: ['Decrease Hitpoints by 2 per tick'], durationMs: 18_000 }
  const songClient: ClientHpFacts = { hp: [{ base: -2, max: 0, calc: 109, perTick: true }], hpDuration: { formula: 5, value: 2 }, song: true }
  // The page's three ticks stand; its flat line still takes the client's curve (JOS-451): 2 + 30/4.
  assert.deepEqual(spellMetricsAt(song, 30, songClient), { damage: 27, dps: 1.5, dot: true, overSec: 18, clientCurve: true })
  assert.equal(spellMetricsAt(song, 30, { ...songClient, song: undefined })?.source, 'client')
})

test('C-4 a page whose hitpoint lines were all ruled out stays without figures', () => {
  // Cannibalize: a Self spell's decrease is the caster's cost, and the client's slot states the
  // same cost. Neither counts it back in.
  const cannibalize: SpellMetricsInput = { effects: ['Decrease Hitpoints by 50', 'Increase Mana by 40'], targetType: 'Self' }
  assert.equal(spellMetricsAt(cannibalize, 30, { hp: [{ base: -50, max: 0, calc: 100, perTick: false }] }), undefined)
})

