// The mote and fragment calculator's sums, state and words (Malkil, relayed by the owner, 2026-12-16;
// docs/community/requirements/mote-calculator.md): shared/moteCalc.ts, moteCalcState.ts, moteCalcText.ts. The points
// come from the committed item data, so a grade whose numbers change there fails here.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { bestGrade, byGrade, condenseAll, condensePoints, countWith, GRADE_COUNT, moteItemName, motePointsOf, moteSteps, moteTable, planHeld, type MoteFamily, type MoteQuery, type MoteStep, type MoteTable } from '../src/shared/moteCalc.ts'
import { EMPTY_MOTE_FEED, heldCounts, MOTE_CALC_DEFAULT, moteCalcFor, moteQuery, parseMoteCalc, parseMoteFeed, putBackCounts, settleMoteCalc, typeCount, withKind } from '../src/shared/moteCalcState.ts'
import { beyondNote, heldNotes, stepTakes } from '../src/shared/moteCalcText.ts'
import { isPotentialItem } from '../src/shared/currencyLedger.ts'
import { CURRENCY_WINDOW } from '../src/shared/currencyWindow.ts'
import { expToNextTier } from '../src/shared/itemStats.ts'
import { motesSpentAt, motesToReach } from '../src/shared/spellUpgrade.ts'

const items = (JSON.parse(readFileSync(join(import.meta.dirname, '..', 'src', 'main', 'data', 'items.json'), 'utf8')) as { items: Record<string, { stats?: { flags?: string[] } }> }).items
const flagsOf = (name: string): string[] | undefined => items[name.toLowerCase()]?.stats?.flags
const TABLE = moteTable(flagsOf) as MoteTable

const q = (o: Partial<MoteQuery> = {}): MoteQuery => ({ item: true, cur: 0, x: 0, want: 10, fam: 'm', ...o })
const motes = (o: Partial<MoteQuery> = {}): MoteStep[] => moteSteps(TABLE, q(o)).filter((r): r is MoteStep => r.kind === 'mote')
const counts = (o: Partial<MoteQuery> = {}): number[] => motes(o).map((r) => r.count)
const held = (o: Record<number, number>): number[] => Array.from({ length: GRADE_COUNT }, (_, g) => o[g] ?? 0)

test('the item data has every grade, in order: a grade raises an item to its own place in the list', () => {
  assert.ok(TABLE !== null)
  for (const fam of ['m', 'f'] as const) {
    assert.deepEqual(TABLE[fam].map((p) => p.max), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], fam)
    for (let g = 0; g < GRADE_COUNT; g++) {
      const name = moteItemName(fam, g)
      assert.ok(isPotentialItem(name), name)
      assert.ok(CURRENCY_WINDOW.some((c) => c.item === name), `${name} is a row of the currency window`)
    }
  }
  assert.equal(motePointsOf(['No Trade', 'Item Upgrade: 5']), null, 'a page missing a number is not half read')
  assert.equal(moteTable((n) => (n === 'Mote of Potential' ? undefined : flagsOf(n))), null)
})

test("the owner's table (2026-12-16): 1, 2, 2, 2, 4 to +5, and on to +10", () => {
  assert.deepEqual(counts(), [1, 2, 2, 2, 4, 5, 9, 16, 29, 51])
  assert.deepEqual(counts({ fam: 'f' }), [1, 1, 1, 1, 2, 3, 4, 6, 8, 12])
  assert.deepEqual(counts({ item: false }), [1, 2, 1, 1, 1, 1, 1, 1, 1, 2])
  assert.deepEqual(counts({ item: false, fam: 'f' }), [1, 1, 1, 1, 1, 1, 1, 1, 1, 1])
  assert.deepEqual(motes().map((r) => r.grade), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 'an item step takes the lowest grade that works on it')
})

test('extra points carry over: 15/16 on a +4 takes one Major and leaves 4 on the +5 (owner, in game, 2026-12-16)', () => {
  const [a, b] = motes({ cur: 4, x: 15, want: 6 })
  assert.deepEqual([a.need, a.grade, a.count], [1, 4, 1])
  assert.equal(b.carried, 4)
  assert.equal(b.count, Math.ceil(28 / 6))
})

/** Counted by filling the bar one mote at a time, on the gear and spell modules' own curves. */
function byHand(o: { item: boolean; fam: MoteFamily; cur: number; x: number }): number[] {
  const out: number[] = []
  let bank = o.x
  for (let s = o.cur; s < 10; s++) {
    const full = o.item ? (expToNextTier(s) as number) : motesToReach(s + 1)
    const p = TABLE[o.fam][bestGrade(TABLE, o, s)][o.item ? 'item' : 'spell']
    let n = 0
    for (; bank < full; n++) bank += p
    bank -= full
    out.push(n)
  }
  return out
}

test('every start and bar agrees with filling the bar one mote at a time', () => {
  const starts = Array.from({ length: 10 }, (_, cur) => [0, Math.floor(2 ** cur / 3), 2 ** cur - 1].map((x) => ({ cur, x }))).flat()
  for (const [item, fam] of [[true, 'm'], [true, 'f'], [false, 'm'], [false, 'f']] as const) {
    for (const o of starts) assert.deepEqual(counts({ item, fam, ...o }), byHand({ item, fam, ...o }), JSON.stringify({ item, fam, ...o }))
  }
})

test('+a to +b is 2^b - 2^a points', () => {
  for (const [cur, want, points] of [[5, 7, 96], [0, 10, 1023], [4, 5, 16]] as const) {
    assert.equal(motes({ cur, want }).reduce((a, r) => a + r.need, 0), points)
    assert.equal(motesSpentAt(want) - motesSpentAt(cur), points)
  }
})

test('a picked grade is used where it works and ignored where it does not', () => {
  const r = motes({ cur: 4, want: 6, picks: { 4: 5, 5: 2 } })
  assert.deepEqual(r.map((s) => s.grade), [5, 5], 'Greater works on +4; Lesser does not work on +5')
  assert.equal(countWith(TABLE, q({ cur: 4, want: 6 }), motes({ cur: 4, want: 6 })[0], 9), 2)
})

test('void motes take the last steps, spare copies the steps under them, and +11 is the Beyond fragment', () => {
  const rows = moteSteps(TABLE, q({ cur: 8, x: 43, want: 11, voids: 1, copyPoints: 16 }))
  assert.deepEqual(rows.map((r) => [r.kind, r.from]), [['mote', 8], ['void', 9], ['beyond', 10]])
  const first = rows[0] as MoteStep
  assert.deepEqual([first.need, first.covered, first.count], [213, 16, 22])
  assert.equal(moteSteps(TABLE, q({ cur: 3, want: 5, copyPoints: 16 }))[1].kind, 'copies')
  assert.match(beyondNote('item', 0), /^First fill the \+10 bar to 512 \/ 1,024\. Motes stop at \+10/)
  assert.match(beyondNote('item', 512), /ready/)
})

const plan = (o: Partial<MoteQuery>, inv: Record<number, number>, condense = false): ReturnType<typeof planHeld> => {
  const query = q(o)
  return planHeld(TABLE, query, moteSteps(TABLE, query), { counts: held(inv), condense })
}

test("the player's motes: the step's grade first, another that works instead, and what is short", () => {
  const p = plan({ want: 5 }, { 0: 6, 2: 2, 4: 30 })
  assert.deepEqual(p.map((s) => s.short), [0, 0, 0, 0, 0])
  assert.deepEqual(p[0].use, [{ grade: 0, n: 1 }])
  assert.deepEqual(p[1].use, [{ grade: 4, n: 1 }], 'no Minor: one Major does +1')
  assert.deepEqual(plan({ cur: 6, x: 2, want: 7 }, { 4: 50 })[0], { have: 0, use: [], condense: [], short: 9, count: 9 }, 'a Major does not work on a +6')
})

test("what the player's own motes leave over reaches the next step, more or less than the table's", () => {
  const more = plan({ cur: 1, want: 3 }, { 4: 5 })
  assert.deepEqual(more[1].use, [{ grade: 4, n: 1 }], 'a Major on +1 leaves 3 points, so +2 needs one more point')
  assert.equal(more[1].count, 1)
  // 2 Major and 1 Greater are exactly 16, so nothing carries and five Greater are one short of 32
  const less = plan({ cur: 4, want: 6 }, { 4: 2, 5: 6 })
  assert.deepEqual([less[1].have, less[1].count, less[1].short], [5, 6, 1])
  const step = motes({ cur: 4, want: 6 })[1]
  assert.deepEqual(heldNotes(step, less[1]), ['With yours it takes 6: less is left over from the step before.'])
})

test('every plan adds up: what is spent and bought fills every step, and nothing is spent twice', () => {
  let seed = 11
  const rnd = (n: number): number => (seed = (seed * 16807) % 2147483647) % n
  for (let k = 0; k < 3000; k++) {
    const item = rnd(2) === 0
    const fam: MoteFamily = rnd(2) === 0 ? 'm' : 'f'
    const cur = rnd(9)
    const query = q({ item, fam, cur, x: rnd(2 ** cur), want: cur + 1 + rnd(10 - cur) })
    const rows = moteSteps(TABLE, query)
    const inv = held(Object.fromEntries(Array.from({ length: GRADE_COUNT }, (_, g) => [g, rnd(3) === 0 ? rnd(40) : 0])))
    const out = planHeld(TABLE, query, rows, { counts: inv, condense: rnd(2) === 0 })
    const left = [...inv]
    let bank = 0
    out.forEach((s, i) => {
      const r = rows[i] as MoteStep
      for (const c of s.condense) {
        left[c.grade] -= c.n
        left[c.grade + 1] += c.made
        assert.equal(c.n, 2 * c.made)
      }
      let got = bank + s.short * r.each
      for (const u of s.use) {
        left[u.grade] -= u.n
        got += u.n * TABLE[fam][u.grade][item ? 'item' : 'spell']
        assert.ok(!item || TABLE[fam][u.grade].max > r.from, 'a grade past its max tier is never spent')
      }
      assert.ok(got >= r.need, JSON.stringify({ query, inv, i, s }))
      bank = got - r.need
    })
    assert.ok(left.every((n) => n >= 0), JSON.stringify({ query, inv, left }))
  }
})

test('condensing: two into one, off unless asked, never into Infinite', () => {
  const asked = plan({ cur: 4, want: 5 }, { 3: 8 }, true)[0]
  assert.deepEqual(asked.condense, [{ grade: 3, n: 8, made: 4 }])
  assert.equal(asked.short, 0)
  assert.equal(plan({ cur: 4, want: 5 }, { 3: 8 })[0].short, 4)
  assert.deepEqual(plan({ cur: 9, want: 10 }, { 8: 200 }, true)[0].condense, [])
  const deep = plan({ cur: 4, want: 5 }, { 2: 8, 3: 4 }, true)[0]
  assert.deepEqual(deep.condense, [{ grade: 2, n: 8, made: 4 }, { grade: 3, n: 8, made: 4 }])
  assert.deepEqual(condenseAll(held({ 0: 6, 2: 2, 4: 30, 5: 4 }), 8), { made: 2, left: [0, 1, 1, 1, 0, 1, 1, 0] })
  assert.deepEqual(condensePoints(TABLE, { item: true, fam: 'm' }, held({ 0: 6, 2: 2, 4: 30, 5: 4 }), 8), { before: 184, after: 38 })
})

test('the totals by grade, and the words for a step', () => {
  assert.deepEqual(byGrade(moteSteps(TABLE, q({ item: false, want: 3 })), (r) => r.count), [{ grade: 0, n: 3 }, { grade: 2, n: 1 }])
  assert.equal(stepTakes(motes({ cur: 6, x: 2, want: 7 })[0], 'm'), '9 Superior motes')
  assert.equal(stepTakes(motes({ cur: 6, x: 2, want: 7, fam: 'f' })[0], 'f'), '4 Superior fragments')
})

test('the remembered state: junk is its default, numbers stay inside what the others allow', () => {
  assert.deepEqual(parseMoteCalc(null), MOTE_CALC_DEFAULT)
  assert.deepEqual(parseMoteCalc('{nope'), MOTE_CALC_DEFAULT)
  const s = parseMoteCalc(JSON.stringify({ kind: 'spell', cur: 4, x: 99, want: 2, fam: 'f', voids: 9, picks: { 4: 3, 99: 1, 5: 77 }, copies: [{ tier: 4, n: 2 }, 'x'] }))
  assert.deepEqual([s.kind, s.cur, s.x, s.want, s.fam, s.voids], ['spell', 4, 15, 5, 'f', 1])
  assert.deepEqual(s.picks, { 4: 3 })
  assert.deepEqual(parseMoteCalc(JSON.stringify(s)), s, 'a round trip changes nothing')
  assert.equal(moteQuery({ ...s, copies: [{ tier: 4, n: 2 }] }).copyPoints, 0, 'a spell has no spare copies')
  assert.equal(settleMoteCalc({ ...MOTE_CALC_DEFAULT, cur: 10, x: 600 }).x, 600, "an item's +10 bar counts to 1,024")
  assert.equal(settleMoteCalc({ ...MOTE_CALC_DEFAULT, kind: 'spell', cur: 10, x: 600 }).x, 0)
})

test('an item read from the screen or its page fills the calculator one step up', () => {
  const s = moteCalcFor({ ...MOTE_CALC_DEFAULT, kind: 'spell', picks: { 3: 4 }, voids: 2 }, { name: 'Dagas', tier: 6, fraction: 2 })
  assert.deepEqual([s.kind, s.name, s.cur, s.x, s.want, s.voids, s.picks], ['item', 'Dagas', 6, 2, 7, 0, {}])
  assert.equal(withKind(s, 'disc').name, '')
})

test('counts: read ones, typed over for one character, put back with one press', () => {
  const feed = parseMoteFeed(JSON.stringify({ ...EMPTY_MOTE_FEED, who: 'Ab_srv', m: [6, null, 2], at: 5, table: TABLE }))
  assert.deepEqual(feed.table, TABLE)
  assert.equal(heldCounts(MOTE_CALC_DEFAULT, EMPTY_MOTE_FEED).blank, true)
  const typed = typeCount(MOTE_CALC_DEFAULT, feed, 0, 50)
  assert.deepEqual(heldCounts(typed, feed).known.slice(0, 3), [50, null, 2])
  assert.equal(heldCounts(typed, { ...feed, who: 'Cd_srv' }).typed, false, "another character's typed counts are not shown")
  assert.deepEqual(heldCounts(putBackCounts(typed), feed).counts.slice(0, 3), [6, 0, 2])
  assert.equal(heldCounts(typeCount(typed, feed, 0, null), feed).typed, false)
})
