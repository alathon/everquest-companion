// gapSpellFacts.ts READS A PATCHED spells_us.txt IN THE LAYOUT THE OTHER READERS INDEX
// (resist/spellsUsLayout.ts `unshiftRow`; 2026-12-01 patch check: Ice Comet read `Cold (0)`, its row
// says -10, because the resist adjust was taken at raw 78, the old column 77).
//
// THE CLAIM UNDER TEST: the icon, the resist adjust and the description's id come from the same
// columns on an unpatched row, a 2026-10-13 row (one column at 52), a 2026-11-16 row (sixteen more
// after aemaxtargets) and a 2026-12-01 row (one more between aemaxtargets and the slots, 191 fields). Rows are invented in Ice Comet's shape: nothing from the game's file.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spellFactsFrom } from '../src/main/gapSpellFacts'

const SLOTS = '1|0|-500|0|100|500'

/** An unpatched 173-field row: icon 75, resist adjust 78, description id 85, effect slots at 172. */
function unpatched(): string[] {
  const f = Array.from({ length: 173 }, () => '0')
  f[0] = '732'
  f[1] = 'Ice Comet'
  f[8] = '6000'
  f[14] = '200'
  f[29] = '3'
  for (let i = 36; i < 52; i++) f[i] = '255'
  f[47] = '49'
  f[75] = '56'
  f[77] = '71'
  f[78] = '-10'
  f[85] = '732'
  f[172] = SLOTS
  return f
}

/** The row as a patch writes it: one column at 52, then `extra` more after aemaxtargets (144). */
function patched(extra: number): string[] {
  const f = unpatched()
  f.splice(52, 0, 'x')
  if (extra > 0) f.splice(145, 0, ...Array.from({ length: extra }, () => 'y'))
  return f
}

const DB = '732^6^Hurls a comet of ice.^0^'

for (const [label, row] of [
  ['unpatched', unpatched()],
  ['2026-10-13 (one column)', patched(0)],
  ['2026-11-16 (seventeen columns)', patched(16)],
  // 2026-12-01: one more, somewhere in raw 145..189 (an unread block); placed mid-block here.
  ['2026-12-01 (eighteen columns)', [...patched(16).slice(0, 175), 'z', ...patched(16).slice(175)]]
] as const) {
  test(`${label}: icon 56, Cold (-10), the description`, () => {
    // A few rows, so the layout vote has a sample.
    const text = [row, row, row].map((r) => r.join('^')).join('\n')
    const facts = spellFactsFrom(text, '', ['Ice Comet'], DB)['Ice Comet']
    assert.equal(facts.icon, 56)
    assert.equal(facts.resist, 'Cold (-10)')
    assert.equal(facts.description, 'Hurls a comet of ice.')
    assert.equal(facts.mana, 200)
    assert.deepEqual(facts.classes, [{ cls: 'Wizard', level: 49 }])
  })
}
