// THE `[SpellLoadouts]` WRITER (src/shared/spellSetsWrite.ts; fork #13 P2).
//
// Fixtures are written here from the format measured on 2026-11-29
// (docs/community/plans/BASICALLY_DONE/2026-11-29-spell-sets.md), not copied from a player's file: every inuse
// line first, then each used slot's name and fourteen gems in slot order, CRLF, sections around.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseSpellSets, SPELL_SET_SLOTS } from '../src/shared/spellSetsFile'
import {
  copySpellLoadouts,
  gameNameOrder,
  outsideSpellLoadouts,
  planSpellSetSlots,
  replaceSpellLoadouts,
  sameOutsideSpellLoadouts,
  spellLoadoutsSection,
  type SpellSetToWrite
} from '../src/shared/spellSetsWrite'

type SetRow = [slot: number, name: string, gems: number[]]

function gems14(ids: number[]): number[] {
  return [...ids, ...Array<number>(14 - ids.length).fill(-1)]
}

/** A file the way the game writes it, with the given used slots (in slot order). */
function file(sets: SetRow[], eol = '\r\n'): string {
  const used = new Set(sets.map((s) => s[0]))
  const lines = ['[HotButtons]', 'Page1Button1=B0,@-1,0000000000000000,0,,', '', '[SpellLoadouts]']
  for (let n = 1; n <= SPELL_SET_SLOTS; n++) lines.push(`SpellLoadout${String(n)}.inuse=${used.has(n) ? '1' : '0'}`)
  for (const [slot, name, ids] of sets) {
    lines.push(`SpellLoadout${String(slot)}.name=${name}`)
    gems14(ids).forEach((g, k) => lines.push(`SpellLoadout${String(slot)}.slot${String(k + 1)}=${String(g)}`))
  }
  lines.push('[Socials]', 'Page2Button1Name=Assist', 'Page2Button1Line1=/assist', '')
  return lines.join(eol)
}

const PLAIN: SetRow[] = [
  [1, 'BuffSet', [158, 170]],
  [2, 'Damage', [93, 94, 95]],
  [3, 'EnchBuffs', [61]],
  [4, 'LORD', []],
  [5, 'RESET: Damage', [93]],
  [6, 'RESET:buffs', [158]],
  [7, 'ResistBuffs', [60, 61]],
  [8, 'WBM: All', [74067]]
]
const GAPS: SetRow[] = [
  [1, 'Alpha', [1, 2]],
  [3, 'beta', [3]],
  [4, 'Gamma', [74012, -1, 74067]],
  [9, 'zed', [5]]
]

const asWritten = (text: string): SpellSetToWrite[] => parseSpellSets(text)

test('no edits: the section comes back byte for byte (the plan fixture, slots 1..n as the game writes them)', () => {
  const text = file(PLAIN)
  const out = replaceSpellLoadouts(text, asWritten(text))
  assert.equal(spellLoadoutsSection(out), spellLoadoutsSection(text))
  assert.equal(out, text)
})

test('a file with gaps in its slot numbers is written back as 1..n, as the game writes its own files', () => {
  const text = file(GAPS)
  const out = replaceSpellLoadouts(text, asWritten(text))
  assert.equal(out, file(GAPS.map(([, name, ids], i): SetRow => [i + 1, name, ids])))
})

test('the game name order is case folded by character code', () => {
  const names = ['WBM: All', 'resistbuffs', 'RESET:buffs', 'RESET: Damage', 'LORD', 'Damage', 'BuffSet']
  assert.deepEqual([...names].sort(gameNameOrder), ['BuffSet', 'Damage', 'LORD', 'RESET: Damage', 'RESET:buffs', 'resistbuffs', 'WBM: All'])
})

test('a rename re-sorts the sets, and the slots are numbered 1..n again', () => {
  const text = file(GAPS)
  const sets = asWritten(text).map((s) => (s.name === 'Alpha' ? { ...s, name: 'Zulu' } : s))
  const back = parseSpellSets(replaceSpellLoadouts(text, sets))
  assert.deepEqual(
    back.map((s) => [s.slot, s.name]),
    [
      [1, 'beta'],
      [2, 'Gamma'],
      [3, 'zed'],
      [4, 'Zulu']
    ]
  )
  assert.deepEqual(back[3].gems.slice(0, 3), [1, 2, null])
})

test('a delete leaves no gap (the sets after it move up one); a new set is put in name order', () => {
  const text = file(PLAIN)
  const deleted = asWritten(text).filter((s) => s.name !== 'Damage')
  const afterDelete = replaceSpellLoadouts(text, deleted)
  assert.ok(afterDelete.includes('SpellLoadout2.inuse=1\r\n'))
  assert.ok(afterDelete.includes('SpellLoadout7.inuse=1\r\nSpellLoadout8.inuse=0\r\n'))
  assert.deepEqual(
    parseSpellSets(afterDelete).map((s) => [s.slot, s.name]),
    ['BuffSet', 'EnchBuffs', 'LORD', 'RESET: Damage', 'RESET:buffs', 'ResistBuffs', 'WBM: All'].map((n, i) => [i + 1, n])
  )
  assert.deepEqual(parseSpellSets(afterDelete)[1].gems.slice(0, 2), [61, null])
  const added = [...asWritten(text), { name: 'Heals', gems: [12, null, 13] }]
  const back = parseSpellSets(replaceSpellLoadouts(text, added))
  assert.deepEqual(back.find((s) => s.name === 'Heals'), { slot: 4, name: 'Heals', gems: gems14([12, -1, 13]).map((g) => (g < 0 ? null : g)) })
  assert.equal(back.length, 9)
})

test('the inuse lines come first for all 60 slots, then each set with its fourteen gems', () => {
  const out = replaceSpellLoadouts(file([]), [{ name: 'Only', gems: [158] }])
  const section = spellLoadoutsSection(out).split('\r\n')
  assert.equal(section[0], '[SpellLoadouts]')
  assert.equal(section[1], 'SpellLoadout1.inuse=1')
  assert.equal(section[60], 'SpellLoadout60.inuse=0')
  assert.equal(section[61], 'SpellLoadout1.name=Only')
  assert.equal(section[62], 'SpellLoadout1.slot1=158')
  assert.equal(section[75], 'SpellLoadout1.slot14=-1')
})

test('60 sets are the limit: 60 write, 61 throw', () => {
  const sixty = Array.from({ length: 60 }, (_, i) => ({ name: `Set ${String(i).padStart(2, '0')}`, gems: [] }))
  assert.equal(parseSpellSets(replaceSpellLoadouts(file([]), sixty)).length, 60)
  assert.throws(() => planSpellSetSlots([...sixty, { name: 'one more', gems: [] }]), RangeError)
})

test('CRLF is kept; a LF file stays LF; other sections are untouched', () => {
  const crlf = file(PLAIN)
  const out = replaceSpellLoadouts(crlf, [{ name: 'Only', gems: [1] }])
  assert.ok(!/[^\r]\n/.test(out))
  assert.equal(outsideSpellLoadouts(out), outsideSpellLoadouts(crlf))
  assert.ok(sameOutsideSpellLoadouts(crlf, out))
  const lf = file(PLAIN, '\n')
  const outLf = replaceSpellLoadouts(lf, [{ name: 'Only', gems: [1] }])
  assert.ok(!outLf.includes('\r'))
  assert.ok(sameOutsideSpellLoadouts(lf, outLf))
})

test('a file with no section gets one at the end; lines in the section that are not set keys are kept', () => {
  const bare = '[Socials]\r\nPage2Button1Name=A'
  const out = replaceSpellLoadouts(bare, [{ name: 'X', gems: [] }])
  assert.ok(out.startsWith('[Socials]\r\nPage2Button1Name=A\r\n[SpellLoadouts]\r\n'))
  assert.ok(sameOutsideSpellLoadouts(bare, out))
  const odd = file(PLAIN).replace('[SpellLoadouts]\r\n', '[SpellLoadouts]\r\nSomethingElse=1\r\n')
  const kept = replaceSpellLoadouts(odd, [])
  assert.ok(kept.includes('[SpellLoadouts]\r\nSomethingElse=1\r\nSpellLoadout1.inuse=0'))
})

test('a copy restores the sets line for line and leaves the rest as it is now', () => {
  const old = file(PLAIN)
  const now = file(GAPS).replace('/assist', '/assist %t')
  const out = copySpellLoadouts(now, old)
  assert.equal(spellLoadoutsSection(out), spellLoadoutsSection(old))
  assert.ok(out.includes('/assist %t'))
  assert.ok(sameOutsideSpellLoadouts(now, out))
})
