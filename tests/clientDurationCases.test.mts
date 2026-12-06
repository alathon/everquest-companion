// THE BUFF DURATION FORMULA HAS TWO COPIES, and this file and its Rust twin hold them to one answer.
//
// `src/shared/spellMetrics.ts clientDurationTicks` is the Spell sets' buff length; the engine's
// `engine/crates/fold/src/client_duration.rs` is the Buffs tab's timer floor (2026-12-05, owner:
// read each spell's formula from the player's own spells_us.txt). Both answer
// `tests/fixtures/client-duration-cases.json`; the Rust test reads the same file, so a change to
// either copy that the other did not make turns one of the two red.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { clientDurationTicks } from '../src/shared/spellMetrics'

interface Case {
  formula: number
  cap: number
  level: number
  ticks: number | null
}

const { cases } = JSON.parse(
  readFileSync(new URL('./fixtures/client-duration-cases.json', import.meta.url), 'utf8')
) as { cases: Case[] }

test('the TypeScript formula answers every shared case', () => {
  assert.ok(cases.length > 400)
  for (const c of cases) {
    assert.equal(clientDurationTicks({ formula: c.formula, value: c.cap }, c.level), c.ticks, JSON.stringify(c))
  }
})

test('the shared cases cover every code both copies read, and the codes left to the page', () => {
  const codes = new Set(cases.map((c) => c.formula))
  for (const code of [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 0, 13, 14, 50, 51, 3600]) {
    assert.ok(codes.has(code), `code ${code}`)
  }
  assert.ok(!codes.has(5) && !codes.has(15), 'the two codes the copies answer differently stay out')
})
