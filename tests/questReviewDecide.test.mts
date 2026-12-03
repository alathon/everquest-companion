// What one recorded subagent output makes of a page (scripts/sources/questReviewDecide.ts):
// stamp, additive override with no judge (D18), judge file, flag; the judge's verdicts, a log
// override and its evidence (D17), owner overrides (D15), retirement when the rules catch up.
// Hand-written outputs only; no model is called.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rulesHash } from '../scripts/sources/questReviewCompare'
import { decideJudge, decideOwner, decideReading, keepOwner, reasonFrom } from '../scripts/sources/questReviewDecide'
import type { QuestDetail } from '../src/shared/quests/types'
import { LENKA_RULES, lenkaContext, lenkaReading } from './questReviewFixtures.mts'

test('a reading that agrees with the rules is a stamp', () => {
  const rules: QuestDetail = { steps: [{ id: 'x', order: 0, kind: 'give', npc: 'Olunea Miltin', gives: [{ item: 'Snapped Pole' }], text: 'Give the Snapped Pole to Olunea Miltin' }], handIns: [{ item: 'Snapped Pole' }] }
  const reading = { ...lenkaReading(), steps: [lenkaReading().steps[2]], handIns: [{ item: 'Snapped Pole' }] }
  const d = decideReading(reading, lenkaContext({ rules, rulesHash: rulesHash(rules) }))
  assert.equal(d.kind, 'done')
  if (d.kind === 'done') assert.deepEqual([d.review.verdict, d.review.models, d.review.reading?.page], ['agrees', ['haiku'], "Lenka's Pouch"])
})

test('only additive differences and a valid reading: the override is written with no judge', () => {
  const d = decideReading(lenkaReading(), lenkaContext())
  assert.equal(d.kind, 'done')
  if (d.kind !== 'done') return
  const r = d.review
  assert.deepEqual([r.verdict, r.by, r.models, r.reason], ['override', 'ai', ['haiku'], 'prose'])
  assert.deepEqual(Object.keys(r.override ?? {}).sort(), ['handIns', 'steps'], 'only the fields that differ')
  assert.match(r.wikiFix ?? '', /Checklist/)
  assert.deepEqual(r.signals, ['uncoveredHandIn'])
})

test('an additive reading that names something off the page is flagged, not applied', () => {
  const reading = lenkaReading()
  reading.handIns.push({ item: 'Voucher Ticket' })
  const d = decideReading(reading, lenkaContext())
  assert.equal(d.kind, 'done')
  if (d.kind === 'done') {
    assert.equal(d.review.verdict, 'flagged')
    assert.equal(d.review.override, undefined)
    assert.equal(d.review.reading?.page, "Lenka's Pouch", 'the reading is kept, so a later rule change re-decides it with no model')
    assert.deepEqual(d.review.validation?.unmatched, ['item "Voucher Ticket": not on the page'])
  }
})

test('a name on the page our data lacks no longer blocks an override (the trial\'s six good readings)', () => {
  const reading = lenkaReading()
  reading.steps[0].zone = "Seafarer's Roost"
  const d = decideReading(reading, lenkaContext())
  assert.equal(d.kind, 'done')
  if (d.kind === 'done') {
    assert.equal(d.review.verdict, 'override')
    assert.deepEqual(d.review.validation?.unresolved, ['zone "Seafarer\'s Roost": not in our data'])
    assert.equal(d.review.override?.steps?.[0].zone, "Seafarer's Roost")
  }
})

test('a count the page does not state is dropped and the rest of the override stands', () => {
  const reading = lenkaReading()
  reading.handIns[0].count = 4
  const d = decideReading(reading, lenkaContext())
  assert.equal(d.kind === 'done' && d.review.verdict, 'override')
  if (d.kind === 'done') assert.deepEqual(d.review.override?.handIns?.[0], { item: 'L.S. Pouch' })
})

test('a contradiction goes to the judge', () => {
  const reading = lenkaReading()
  reading.steps[2].npc = 'Bronto Thudfoot'
  const d = decideReading(reading, lenkaContext())
  assert.equal(d.kind, 'judge')
  if (d.kind === 'judge') assert.ok(d.differences.some((x) => !x.additive))
})

test('a malformed or misdirected output flags the page and leaves the rules standing', () => {
  assert.equal(decideReading({ page: "Lenka's Pouch" }, lenkaContext()).kind, 'flag')
  const other = decideReading({ ...lenkaReading(), pageRev: 1 }, lenkaContext())
  assert.equal(other.kind, 'flag')
  if (other.kind === 'flag') assert.match(other.why, /not this page at 174357/)
})

test('the judge: rules, flagged, override', () => {
  const ctx = lenkaContext()
  const base = { page: "Lenka's Pouch", pageRev: 174357, note: 'n' }
  const rules = decideJudge({ ...base, verdict: 'rules' }, ctx, lenkaReading(), true)
  assert.equal(rules.kind === 'done' && rules.review.verdict, 'agrees')
  const flagged = decideJudge({ ...base, verdict: 'flagged', reason: 'contradiction', wikiFix: 'Say which.' }, ctx, lenkaReading(), true)
  assert.equal(flagged.kind === 'done' && flagged.review.verdict, 'flagged')
  const o = decideJudge({ ...base, verdict: 'override', final: { handIns: [{ item: 'L.S. Pouch' }, { item: 'Snapped Pole' }] }, reason: 'prose', wikiFix: 'Add a line.' }, ctx, lenkaReading(), true)
  assert.equal(o.kind, 'done')
  if (o.kind === 'done') assert.deepEqual([o.review.verdict, o.review.models, Object.keys(o.review.override ?? {})], ['override', ['haiku', 'sonnet'], ['handIns']])
  const invented = decideJudge({ ...base, verdict: 'override', final: { handIns: [{ item: 'Voucher Ticket' }] }, reason: 'prose', wikiFix: 'x' }, ctx, lenkaReading(), true)
  assert.equal(invented.kind === 'done' && invented.review.verdict, 'flagged')
})

test('a judge reading that rests on the witness is a log override; chat as evidence is refused', () => {
  const said = "Lenka Stoutheart says, 'You found my pouch! Have this Fishing Pole too.'"
  const witness = { lines: [said, "Soandso tells you, 'give her the pouch'"] }
  const ctx = lenkaContext({ witness })
  const final = { handIns: [{ item: 'L.S. Pouch' }, { item: 'Snapped Pole' }] }
  const base = { page: "Lenka's Pouch", pageRev: 174357, verdict: 'override', final, reason: 'missing', note: 'The log shows the hand-in.', wikiFix: 'Add the hand-in.', restsOnWitness: true }
  const log = decideJudge({ ...base, evidence: [said] }, ctx, lenkaReading(), true)
  assert.equal(log.kind, 'done')
  if (log.kind === 'done') assert.deepEqual([log.review.by, log.review.verdict, log.review.evidence], ['log', 'override', [said]])
  const chat = decideJudge({ ...base, evidence: [witness.lines[1]] }, ctx, lenkaReading(), true)
  assert.equal(chat.kind === 'done' && chat.review.verdict, 'flagged')
  const none = decideJudge({ ...base, evidence: [said] }, lenkaContext(), lenkaReading(), true)
  assert.equal(none.kind === 'done' && none.review.verdict, 'flagged', 'no witness file, no log override')
})

test('an owner override is validated and stored with no model; --keep re-stamps it at a new revision', () => {
  const input = { override: { handIns: [{ item: 'L.S. Pouch' }, { item: 'Snapped Pole' }] }, reason: 'prose', note: 'Played it.' }
  const res = decideOwner(input, lenkaContext())
  assert.equal(res.ok, true)
  if (!res.ok) return
  assert.deepEqual([res.review.by, res.review.models, res.review.verdict], ['owner', undefined, 'override'])
  assert.equal(decideOwner({ ...input, override: { handIns: LENKA_RULES.handIns } }, lenkaContext()).ok, false, 'nothing to override')
  assert.equal(decideOwner({ ...input, override: { handIns: [{ item: 'Voucher Ticket' }] } }, lenkaContext()).ok, false)
  const kept = keepOwner(res.review, lenkaContext({ pageRev: 180000 }))
  assert.equal(kept.ok && kept.review.pageRev, 180000)
})

test('retirement: once the rules read what the override says, the same reading is a stamp', () => {
  const fixed: QuestDetail = { ...LENKA_RULES, handIns: lenkaReading().handIns, steps: [] }
  const reading = { ...lenkaReading(), steps: [] }
  const d = decideReading(reading, lenkaContext({ rules: fixed, rulesHash: rulesHash(fixed) }))
  assert.equal(d.kind === 'done' && d.review.verdict, 'agrees')
})

test('the reason an additive reading names comes from its problems', () => {
  assert.deepEqual([reasonFrom([]), reasonFrom(['Two lines contradict each other']), reasonFrom(['It is unclear which NPC']), reasonFrom(['The count is not stated'])], ['prose', 'contradiction', 'ambiguous', 'missing'])
})

test("a Sonnet ruling whose rules moved is compared itself: kept when it only adds, retired when the rules caught up, re-judged on a contradiction", async () => {
  const { carriedRuling } = await import('../scripts/sources/questReviewDecide')
  const ctx = lenkaContext()
  const prior = {
    page: "Lenka's Pouch", pageid: 15544, pageRev: 174357, rulesHash: 'old', reviewedAt: 'd', by: 'ai' as const, models: ['haiku', 'sonnet'], verdict: 'override' as const,
    override: { handIns: [{ item: 'Snapped Pole' }, { item: 'Lenka Pouch' }] }, reading: lenkaReading()
  }
  const kept = carriedRuling(prior, ctx)
  assert.equal(kept?.kind, 'done')
  if (kept?.kind === 'done') {
    assert.deepEqual([kept.review.verdict, kept.review.rulesHash, kept.review.models], ['override', ctx.rulesHash, ['haiku', 'sonnet']])
    assert.deepEqual(kept.review.override, { handIns: [{ item: 'Snapped Pole' }, { item: 'Lenka Pouch' }] })
  }
  const caught = carriedRuling({ ...prior, override: { handIns: [{ item: 'Snapped Pole' }] } }, ctx)
  assert.equal(caught?.kind === 'done' ? caught.review.verdict : undefined, 'agrees')
  // a contradiction (the ruling drops the rules' hand-in) goes back to a judge: no decision here
  assert.equal(carriedRuling({ ...prior, override: { handIns: [{ item: 'Lenka Pouch' }] } }, ctx), undefined)
  // a Haiku-only override with its reading is decided from that reading, as before
  assert.equal(carriedRuling({ ...prior, models: ['haiku'] }, ctx), undefined)
  // with no reading stored, any AI override is compared as it stands
  assert.equal(carriedRuling({ ...prior, models: ['haiku'], reading: undefined }, ctx)?.kind, 'done')
})
