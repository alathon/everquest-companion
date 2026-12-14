// shotChecks.ts — an item window reading's checks, folded for the Gaps card (owner, 2026-12-13, on
// Tunic of Wrath +4's seven orange chips: "this is overwhelming and not helpful. what is it trying to
// tell me with all that orange text?"). A +N window's notes (the head, one per stat left `?`, the merge
// progress, the Dec 8 patch) become ONE line with the per-stat ranges under Details; a filled exaltation
// slot's note becomes one short line, its long form under the same Details. Every other check (a
// misread number, a flag OCR could not place) stays a chip of its own.
//
// The checks are matched by their words, not carried as fields, because a reading kept before this
// change holds the same strings (itemShotsStore, localStorage). The words come from
// shared/itemWindow.ts (`tierParts`, `exaltNote`) and shared/itemDelevel.ts (`leftNote`,
// `stateNote`, `windowFixNote`, `tierBarFraction`); tests/shotChecks.test.mts reads them from there.

/** The +N head (`tierParts`). */
const TIER_HEAD = /^This window is \+(\d+): its numbers are the upgraded item's, not the page's\./
/** A number left `?` (`leftNote`): its read, and its +0 values (`38, 40`, `19.9 to 22.9`) or none. */
const LEFT_NOTE = /^(.+?) at \+\d+: (?:any of (.+) at \+0 gives it, so it is left as \? for you to fill|no \+0 value gives it \(a misread\?\): fill it from the item at \+0)\.$/
/** A number whose +0 value does not scale back (`delevel` `missed`). */
const MISSED_NOTE = /^(.+): the \+0 value does not scale back to the window's number: check it\.$/
/** The +N window's other notes, kept whole under Details. */
const TIER_NOTES = [
  /^Merge progress /,
  /^The Dec 8 patch fixed upgraded stats/,
  /^The Tier bar read /,
  /^Amplified \+11 /,
  /^The window does not say whether its Amplification slot/,
  /^Accuracy \+\S+ is not what the upgrade gives at \+/
]
/** An effect not written for a filled exaltation slot (`exaltNote`). */
const EXALT_NOTE = /^(\w+) effect (.+) not written: the item's (\w+) Exaltation slot holds (.+), and the window cannot tell its effect from the item's own\. Check the item's page\.$/

/** The +N window's notes as one. */
export interface TierFold {
  tier: number
  /** The numbers left `?`: no single +0 value gives them. */
  left: number
  /** One short line per number left, then the other +N notes whole. */
  details: string[]
}

/** A check shown as one line; `full` its long form, for Details, when the line is shortened. */
export interface CheckLine {
  line: string
  full?: string
}

export interface FoldedChecks {
  tier?: TierFold
  /** Filled exaltation slots' effects, one short line each. */
  exalts: CheckLine[]
  /** Every other check, as it was. */
  rest: string[]
}

/** `38, 40` -> `38 or 40`; `19.9 to 22.9` stays. */
const orList = (list: string): string => list.replace(/, ([^,]+)$/, ' or $1')

/** One number left `?`, short: `AC 56: 38 or 40 at +0`. */
function leftLine(m: RegExpExecArray): string {
  return m[2] === undefined ? `${m[1]}: no +0 value fits it (a misread?)` : `${m[1]}: ${orList(m[2])} at +0`
}

/** The checks, the +N window's and the exaltation slots' folded. */
export function foldChecks(checks: readonly string[]): FoldedChecks {
  let tier: number | undefined
  let left = 0
  const lefts: string[] = []
  const others: string[] = []
  const exalts: CheckLine[] = []
  const rest: string[] = []
  for (const c of checks) {
    const head = TIER_HEAD.exec(c)
    const l = LEFT_NOTE.exec(c)
    const missed = MISSED_NOTE.exec(c)
    const exalt = EXALT_NOTE.exec(c)
    if (head !== null) tier = Number(head[1])
    else if (l !== null) {
      left++
      lefts.push(leftLine(l))
    } else if (missed !== null) {
      left++
      lefts.push(`${missed[1]}: does not scale back, so check it`)
    } else if (TIER_NOTES.some((r) => r.test(c))) others.push(c)
    else if (exalt !== null) exalts.push({ line: `${exalt[1]} effect ${exalt[2]} left out: the ${exalt[3]} Exaltation slot is filled. Check the item's page.`, full: c })
    else rest.push(c)
  }
  // Without the head these notes are no +N window's: they stay as they were.
  if (tier === undefined) return { exalts, rest: checks.filter((c) => !EXALT_NOTE.test(c)) }
  return { tier: { tier, left, details: [...lefts, ...others] }, exalts, rest }
}

/** Numbers left `?` in a statsblock. */
export const unknownsIn = (block: string | undefined): number => (block?.match(/:\s*\?/g) ?? []).length

const stats = (n: number): string => `${String(n)} base stat${n === 1 ? '' : 's'}`

/**
 * The +N window's one line. `pending`: the box still holds the +N numbers (Copy wiki page leaves them
 * out), and `left` numbers will be `?` (null: the rules could not take the window back at all); else
 * the player took the +0 stats and `left` are still `?`.
 */
export function tierLine(tier: number, pending: boolean, left: number | null): string {
  const t = String(tier)
  if (left === null) return `Pasted window is +${t} (upgraded): its base stats can't be worked out. Set the box to the +0 stats.`
  const marks = left === 1 ? 'the ?' : `the ${String(left)} ?s`
  if (pending) return left === 0 ? `Pasted window is +${t} (upgraded): every base stat works back exactly. Use the +0 stats.` : `Pasted window is +${t} (upgraded): ${stats(left)} can't be worked out exactly. Use the +0 stats, then fill in ${marks}.`
  return left === 0 ? `Pasted window was +${t}: the box holds the +0 stats.` : `Pasted window was +${t}: fill in ${marks} in the box.`
}

/** The kept reading's fields the +N line reads. */
export interface KeptTier {
  tier?: number
  statsblock?: string
  baseStatsblock?: string
}

/** What the card shows of a reading's checks (ShotNotes.tsx). */
export interface ShotNotesView {
  /** The +N window's one line; `pending`: its buttons show (the box still holds the +N numbers). */
  tier?: { line: string; warn: boolean; pending: boolean }
  /** One short line per filled exaltation slot. */
  exalts: string[]
  /** Under Details: the per-stat ranges, the other +N notes, the exaltation notes whole. */
  details: string[]
  /** Every other check, a chip each. */
  rest: string[]
}

/** The +N line of a kept reading: from its `tier` while the box is +N, else from the checks' head. */
function tierView(kept: KeptTier, fold: FoldedChecks): ShotNotesView['tier'] {
  const pending = (kept.tier ?? 0) > 0
  const tier = pending ? kept.tier : fold.tier?.tier
  if (tier === undefined) return undefined
  // Waiting: what "Use the +0 stats" will leave `?`; taken: what the box still holds as `?`.
  const left = pending ? (kept.baseStatsblock === undefined ? null : unknownsIn(kept.baseStatsblock)) : unknownsIn(kept.statsblock)
  return { line: tierLine(tier, pending, left), warn: pending || (left ?? 0) > 0, pending }
}

/** A reading's checks as the card shows them; no kept reading, no +N line. */
export function shotNotes(kept: KeptTier | undefined, checks: readonly string[]): ShotNotesView {
  const fold = foldChecks(checks)
  const tier = kept === undefined ? undefined : tierView(kept, fold)
  const details = [...(fold.tier?.details ?? []), ...fold.exalts.map((e) => e.full ?? e.line)]
  return { ...(tier === undefined ? {} : { tier }), exalts: fold.exalts.map((e) => e.line), details, rest: fold.rest }
}
