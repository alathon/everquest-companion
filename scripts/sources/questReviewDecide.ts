/**
 * What one subagent output makes of a page (plan Q4 revised, D10 to D18). PURE: the run
 * (questReviewRun.ts) reads the files and writes what this returns.
 *
 *   reader output  agrees with the rules           -> stamp `agrees`
 *                  only additive differences, valid -> override straight away (models: haiku)
 *                  only additive, a name fails      -> flagged (the page is read again next time)
 *                  a contradiction                  -> a judge file for a Sonnet subagent
 *   judge output   rules | flagged | override (validated again; `restsOnWitness` -> by: 'log')
 *   owner input    validated the same way, stored with by: 'owner' (or 'log' with evidence)
 *
 * A malformed output flags the page and the rules stand; it never throws.
 */
import type { QuestEntry } from '../../src/shared/types'
import type { QuestDetail } from '../../src/shared/quests/types'
import type { QuestNames } from './questNames'
import type { NameIndexes } from './questPack'
import { allAdditive, compareReading, describeDiff } from './questReviewCompare'
import type { Difference } from './questReviewCompare'
import { checkJudgeOutput, checkOwnerInput, checkReaderOutput, readingFields } from './questReviewSchema'
import type { JudgeOutput, ReaderOutput, ReadingFields, ReviewReason, Witness } from './questReviewSchema'
import { isHandOrLog, overrideFrom } from './questReviewStore'
import type { QuestReview, ReviewBy } from './questReviewStore'
import { evidenceFaults, recordsOf, resolverFor, validateReading } from './questReviewValidate'
import type { CheckedReading, Validation } from './questReviewValidate'

export interface PageContext {
  page: string
  pageid: number
  pageRev: number
  rulesHash: string
  rules: QuestDetail
  catalog: QuestEntry
  wikitext: string
  names: QuestNames
  /** questResolve.ts's tables of our data (questPack.ts `nameIndexes`): the in-our-data checks find a
   *  name the way the pack does. Absent (a test): exact names and redirects only */
  indexes?: NameIndexes
  witness?: Witness
  signals: readonly string[]
  audit: boolean
  today: string
}

export type Decision =
  | { kind: 'done'; review: QuestReview; differences: Difference[] }
  | { kind: 'judge'; reading: ReaderOutput; differences: Difference[]; validation: Validation }
  | { kind: 'flag'; why: string }

const flag = (why: string): Decision => ({ kind: 'flag', why })

function base(ctx: PageContext, models: string[]): QuestReview {
  const r: QuestReview = { page: ctx.page, pageid: ctx.pageid, pageRev: ctx.pageRev, rulesHash: ctx.rulesHash, reviewedAt: ctx.today, by: 'ai', models, verdict: 'agrees' }
  if (ctx.signals.length > 0) r.signals = [...ctx.signals]
  if (ctx.audit) r.audit = true
  return r
}

export function validateFor(f: ReadingFields, ctx: PageContext): CheckedReading {
  return validateReading(f, { wikitext: ctx.wikitext, witness: ctx.witness, resolves: resolverFor(ctx.names, ctx.catalog, ctx.rules, ctx.indexes), records: recordsOf(ctx.names, ctx.indexes) })
}

/** The reader's `problems` as one reason (D18: an additive reading names its own). */
export function reasonFrom(problems: readonly string[]): ReviewReason {
  const text = problems.join(' ').toLowerCase()
  if (/contradict|conflict|disagree/.test(text)) return 'contradiction'
  if (/ambigu|unclear|could mean|not clear/.test(text)) return 'ambiguous'
  if (/missing|not stated|does not say|doesn't say|unknown|not given/.test(text)) return 'missing'
  return 'prose'
}

function noteFrom(problems: readonly string[], diffs: readonly Difference[]): string {
  if (problems.length > 0) return problems.join(' ')
  return `The rules miss ${String(diffs.length)} thing(s) the page states: ${diffs.slice(0, 3).map((d) => d.what).join('; ')}`
}

function wikiFixFrom(diffs: readonly Difference[]): string {
  const fields = [...new Set(diffs.map((d) => d.field))]
  if (fields.includes('steps')) return 'Add a Checklist section ({{CheckboxList}}): one line per step, each naming its NPC and the items handed over ("Give [[Item]] to [[NPC]]").'
  if (fields.includes('handIns')) return 'Write each turn-in as its own line: "Give [[Item]] to [[NPC]]", with the count when more than one.'
  if (fields.includes('factionGates')) return 'Fill the infobox\'s Required Faction row with the faction and the standing.'
  return 'State the missing facts in the Walkthrough as plain lines with links.'
}

export function decideReading(raw: unknown, ctx: PageContext): Decision {
  const checked = checkReaderOutput(raw)
  if (!checked.ok) return flag(`reader output malformed: ${checked.faults.slice(0, 4).join('; ')}`)
  const reading = checked.value
  if (reading.page !== ctx.page || reading.pageRev !== ctx.pageRev) return flag(`reader output is for "${reading.page}" at ${String(reading.pageRev)}, not this page at ${String(ctx.pageRev)}`)
  const { validation, fields } = validateFor(readingFields(reading), ctx)
  const kept: ReaderOutput = { ...reading, ...fields }
  const cmp = compareReading(fields, ctx.rules)
  const r: QuestReview = { ...base(ctx, ['haiku']), reading: kept }
  if (validation.unresolved.length > 0 || !validation.ok) r.validation = validation
  if (cmp.differences.length === 0) return { kind: 'done', review: r, differences: [] }
  if (!allAdditive(cmp)) return { kind: 'judge', reading: kept, differences: cmp.differences, validation }
  if (!validation.ok) {
    return { kind: 'done', review: { ...r, verdict: 'flagged', reason: 'format', note: 'The reading names what is not on the page; the rules stand.' }, differences: cmp.differences }
  }
  const review: QuestReview = { ...r, verdict: 'override', override: overrideFrom(fields, ctx.rules, cmp), reason: reasonFrom(reading.problems), note: noteFrom(reading.problems, cmp.differences), wikiFix: reading.wikiFix ?? wikiFixFrom(cmp.differences), validation }
  return { kind: 'done', review, differences: cmp.differences }
}

function npcsOf(ctx: PageContext): string[] {
  return [ctx.catalog.giver, ...(ctx.catalog.relatedNpcs ?? []), ...(ctx.rules.steps ?? []).map((s) => s.npc)].filter((n): n is string => n !== undefined)
}

/** Validation of an override's names, and of its evidence when it rests on the log. */
function overrideFaults(f: ReadingFields, evidence: readonly string[] | undefined, ctx: PageContext): CheckedReading {
  const checked = validateFor(f, ctx)
  if (evidence === undefined) return checked
  const ev = ctx.witness ? evidenceFaults(evidence, ctx.witness, npcsOf(ctx)) : ['evidence: no witness file for this page']
  const unmatched = [...checked.validation.unmatched, ...ev]
  return { fields: checked.fields, validation: { ...checked.validation, ok: unmatched.length === 0, unmatched } }
}

export function decideJudge(raw: unknown, ctx: PageContext, reading: ReaderOutput): Decision {
  const checked = checkJudgeOutput(raw)
  if (!checked.ok) return flag(`judge output malformed: ${checked.faults.slice(0, 4).join('; ')}`)
  const j = checked.value
  if (j.page !== ctx.page || j.pageRev !== ctx.pageRev) return flag(`judge output is for "${j.page}" at ${String(j.pageRev)}, not this page at ${String(ctx.pageRev)}`)
  const r: QuestReview = { ...base(ctx, ['haiku', 'sonnet']), note: j.note, reading }
  if (j.wikiFix) r.wikiFix = j.wikiFix
  if (j.verdict === 'rules') return { kind: 'done', review: r, differences: [] }
  if (j.verdict === 'flagged') return { kind: 'done', review: { ...r, verdict: 'flagged', reason: j.reason ?? 'ambiguous' }, differences: [] }
  return judgeOverride(j, r, ctx)
}

function judgeOverride(j: JudgeOutput, r: QuestReview, ctx: PageContext): Decision {
  const evidence = j.restsOnWitness === true ? (j.evidence ?? []) : undefined
  const { validation, fields } = overrideFaults(j.final ?? {}, evidence, ctx)
  const cmp = compareReading(fields, ctx.rules)
  if (cmp.differences.length === 0) return { kind: 'done', review: r, differences: [] }
  if (!validation.ok) return { kind: 'done', review: { ...r, verdict: 'flagged', reason: j.reason ?? 'format', validation }, differences: cmp.differences }
  const by: ReviewBy = evidence ? 'log' : 'ai'
  const review: QuestReview = { ...r, by, verdict: 'override', override: overrideFrom(fields, ctx.rules, cmp), reason: j.reason ?? 'prose', validation }
  if (evidence) review.evidence = evidence
  return { kind: 'done', review, differences: cmp.differences }
}

export type OwnerResult = { ok: true; review: QuestReview } | { ok: false; faults: string[] }

/** A hand-written override (D15): checked, validated, compared; stored with no model named. */
export function decideOwner(raw: unknown, ctx: PageContext): OwnerResult {
  const checked = checkOwnerInput(raw)
  if (!checked.ok) return { ok: false, faults: checked.faults }
  const o = checked.value
  const by: ReviewBy = o.by ?? 'owner'
  const { validation, fields } = overrideFaults(o.override, by === 'log' ? (o.evidence ?? []) : undefined, ctx)
  if (!validation.ok) return { ok: false, faults: validation.unmatched }
  const cmp = compareReading(fields, ctx.rules)
  if (cmp.differences.length === 0) return { ok: false, faults: ['the rules already read the page this way: nothing to override'] }
  const review: QuestReview = { page: ctx.page, pageid: ctx.pageid, pageRev: ctx.pageRev, rulesHash: ctx.rulesHash, reviewedAt: ctx.today, by, verdict: 'override', override: overrideFrom(fields, ctx.rules, cmp), reason: o.reason, note: o.note, validation }
  if (o.wikiFix) review.wikiFix = o.wikiFix
  if (by === 'log') review.evidence = o.evidence
  return { ok: true, review }
}

/** `owner --keep`: the stored owner or log override re-stamped at the page's new revision, names checked against it. */
export function keepOwner(review: QuestReview, ctx: PageContext): OwnerResult {
  if (review.verdict !== 'override' || !review.override) return { ok: false, faults: ['the stored review is no override'] }
  const { validation } = overrideFaults(review.override, review.by === 'log' ? (review.evidence ?? []) : undefined, ctx)
  if (!validation.ok) return { ok: false, faults: validation.unmatched }
  return { ok: true, review: { ...review, pageRev: ctx.pageRev, rulesHash: ctx.rulesHash, reviewedAt: ctx.today, validation } }
}

export const diffLines = (diffs: readonly Difference[]): string[] => diffs.map(describeDiff)

/**
 * A Sonnet ruling (or an AI override stored with no reading) whose rules moved under an unchanged
 * page (D18, 2026-12-02). A judged review's
 * stored `reading` is the READER's, so deciding from it again would put the raw Haiku reading back
 * over the judge's final (The Cigar lost the judge's combine step and got back a zone the judge took
 * out). The ruling itself is compared with the new rules instead: nothing left to differ retires it;
 * only additive differences keep it, re-stamped, cut to the fields that still differ. A contradiction
 * returns undefined: the caller decides from the reading as before, and a judge rules again.
 */
export function carriedRuling(prior: QuestReview | null, ctx: PageContext): Decision | undefined {
  if (prior?.verdict !== 'override' || !prior.override || isHandOrLog(prior) || prior.pageRev !== ctx.pageRev) return undefined
  // a Haiku-only override's reading IS its source: deciding from the reading is the same thing
  if (prior.reading && !(prior.models ?? []).includes('sonnet')) return undefined
  const fields = prior.override as ReadingFields
  const cmp = compareReading(fields, ctx.rules)
  const stamp = { rulesHash: ctx.rulesHash, reviewedAt: ctx.today }
  if (cmp.differences.length === 0) {
    const { override: _o, reason: _r, wikiFix: _w, ...rest } = prior
    return { kind: 'done', review: { ...rest, ...stamp, verdict: 'agrees' }, differences: [] }
  }
  if (!allAdditive(cmp)) return undefined
  return { kind: 'done', review: { ...prior, ...stamp, override: overrideFrom(fields, ctx.rules, cmp) }, differences: cmp.differences }
}
