// shared/quests/questStepRole.ts — a page line with nothing to link: an ACTION (something the player does)
// or ADVICE (a caution, tip, condition or explanation). PURE.
//
// Owner, 2026-12-03 (The Torrid Corruptor's graph: a column of "Step" boxes on the final hand-in): "the
// app only needs to show ACTION items to users." An action line stays a step; an advice line is no step,
// its words become the quiet "i" note of a step beside it (`QuestStep.note`). A line can be both
// ("Right-click X he hands you back - make sure it has no text; if it does, your turn-in did not work"):
// the action part stays the step's words, the advice tail becomes its note. A line the rules cannot tell
// is an ACTION: never hide something the player must do.
//
// A step's own `role` (an AI reading's label, plan Q4) wins over these rules (`foldAdvice`).

import { stepNodeKind } from './questTemplate'
import type { QuestStep } from './types'

export type QuestLineRole = 'action' | 'advice'

export interface QuestLineSplit {
  role: QuestLineRole
  /** an action: the words that stay the step's line (the whole line unless an advice tail was cut) */
  action?: string
  /** the advice: the whole line, or the tail cut from an action */
  advice?: string
  /** advice that looks ahead (a check before acting, a lead-in ending "..."): it goes on the next step */
  ahead?: boolean
}

type ClauseRole = 'act' | 'advice' | 'ahead'

/** Verbs a line starts with when it tells the player to do something. */
const VERBS = new Set(
  (
    'right-click rightclick click loot kill slay hunt camp farm say hail give hand turn go head travel run walk swim climb jump ' +
    'invis sneak hide wait find locate search look get obtain acquire buy purchase collect gather forage fish mine take bring ' +
    'return deliver talk speak tell ask escort follow protect guard defend open close combine craft make brew bake forge sew ' +
    'use cast summon scribe memorize spawn track read examine inspect pick put place drop destroy equip wear hold attack fight ' +
    'punch interrogate lubricate exchange trade sell have repeat complete finish do quest win enter exit leave dive cross port ' +
    'gate bind zone visit reach raise lower check listen call shout yell pull kite help assist start begin continue proceed ' +
    'target type hit stand sit kneel stay move fill empty cause perform receive show offer steal pickpocket lure swap keep save ' +
    'then also now'
  ).split(' ')
)

/** A word that opens a caution or tip ("Note: ...", "Beware ..."). */
const ADVICE_WORD = /^(?:(?:notes?|n\.?b\.?|tips?|hints?|important|fyi|reminder)\s*[:!.-]|(?:warning|caution|beware)\b)/i
/** A check before acting: it looks ahead to the next step. */
const CHECK = /^(?:make sure|be sure|ensure|remember|keep in mind|double[- ]check)\b/i
/** "Do not", "never", "be quick", "be a Rogue": a caution or a condition, not an act. */
const CAUTION = /^(?:do not|don'?t|never|avoid|careful|be\s)/i
/** Something the page itself says is no part of the quest. */
const NOT_NEEDED = /\bnot (?:required|needed|necessary)\b|\(narrative\b|\bflavou?r text\b/i
/** "Save this until the final turn in", "Bring a few friends", "Lots of running around": tips and summaries. */
const TIP = /^(?:(?:save|keep|hold on to|hang on to)\b.*\b(?:until|for later|later)\b|bring (?:some |a few |a |lots of )?(?:friends|group|help|backup)\b|(?:lots|a lot|plenty) of\b)/i
const HEDGE = /^(?:probably|possibly|perhaps|maybe|apparently|usually|generally|typically|sometimes|often|it seems)\b/i
/** A sentence whose subject is a pronoun, or "you" with a modal: it explains, it does not ask. */
const STATEMENT = /^(?:it|it's|its|this|that|these|those|they|he|she|there|which|who|whose|one can|you(?:'ll| will| can| may| might| could| should| would))\b/i
/** A first word that describes a thing ("roams in", "found behind", "used later"). */
const DESCRIBES = new Set(
  'is are was were has will can may might should could would does did roams spawns respawns despawns pops paths wanders drops sells appears sits stands lives found located seen sold dropped given made used needed required works costs'.split(' ')
)
const TIMER = /\b(?:respawns?|despawns?|spawn time|timer|repops?|pop time)\b/i
const SEE = /\bsee (?:above|below|the (?:list|map|table|page|notes?)\b|page\b|list\b|map\b|notes?\b)|^see\b.*\bfor\b/i
/** A finite verb of a statement ("does not work", "will spawn", "did not work"). */
const FINITE = /\b(?:is|are|was|were|will|won't|does|doesn't|did|didn't|can|cannot|can't|may|might|has|had)\b/i
const CONDITION = /^(?:if|unless|in case)\b/i
const WHEN = /^(?:when|whenever|once|after|upon|as soon as|while|before)\b/i
/** "hit me for 197": the page writer's own story. A lone capital I counts only before a lower-case word ("I got"), not "Bayle List I". */
const FIRST_PERSON = /\b(?:me|my|mine|we|us|our)\b|\bI (?=[a-z])/
/** A short label before the line's words: "Optional:", "START HERE:", "Frontier Mountains:", "128:". */
const LABEL = /^(?:\(\s*optional\s*\)\s*|[^:()"]{1,40}:\s+)/i

/** The line with its quoted words and its brackets blanked, so a said phrase or an aside is never read as the line's verb. */
function bare(s: string): string {
  return s
    .replace(/"[^"]*"/g, ' ')
    .replace(/(^|\s)'[^']*'(?=[\s.,!?;:)]|$)/g, '$1 ')
    .replace(/\([^()]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const firstWord = (s: string): string => (/^[a-z][a-z'-]*/i.exec(s)?.[0] ?? '').toLowerCase()

const startsWithVerb = (s: string): boolean => VERBS.has(firstWord(s))

/** Leading list marks and quote marks off ("** Note:", "'Interrogate'"). */
const unmarked = (s: string): string => s.replace(/^[\s*#\u2022\u2013\u2014-]+/, '').replace(/^['"`]+(?=\w)/, '')

/** A label off the front unless the label itself is advice ("Note:"). */
function unlabelled(s: string): string {
  if (ADVICE_WORD.test(s)) return s
  const m = LABEL.exec(s)
  // "Kill Xicotl: he drops it" keeps its verb: a label never starts with one
  return m && !startsWithVerb(m[0]) ? s.slice(m[0].length) : s
}

/** "If it does, your turn-in did not work": a condition is an act only when its main clause tells the player to do something. */
function conditionRole(b: string, cond: boolean): ClauseRole | undefined {
  const comma = b.indexOf(',')
  const main = comma < 0 ? '' : b.slice(comma + 1).trim()
  if (main !== '') {
    if (startsWithVerb(main)) return 'act'
    if (FIRST_PERSON.test(main) || FINITE.test(main) || STATEMENT.test(main)) return 'advice'
  }
  return cond ? 'advice' : undefined
}

/** What the clause's own words say before any reading of its verb: "Note:", "Make sure", "not required". */
function markedRole(c: string): ClauseRole | undefined {
  if (ADVICE_WORD.test(c) || NOT_NEEDED.test(c)) return 'advice'
  return CHECK.test(c) ? 'ahead' : undefined
}

/** A clause that names no act of its own: it explains, hedges, describes, points elsewhere. */
const explains = (b: string, c: string): boolean =>
  HEDGE.test(b) || STATEMENT.test(b) || DESCRIBES.has(firstWord(b)) || TIMER.test(b) || SEE.test(c) || FINITE.test(b)

/** One clause of a line: something to do, advice, or advice that looks ahead. Unsure is an act. */
function clauseRole(raw: string): ClauseRole {
  const c = unlabelled(unmarked(raw))
  const marked = markedRole(c)
  if (marked) return marked
  const b = bare(c)
  if (TIP.test(b) || CAUTION.test(b) || FIRST_PERSON.test(b)) return 'advice'
  if (startsWithVerb(b)) return 'act'
  const cond = CONDITION.test(b) || WHEN.test(b) ? conditionRole(b, CONDITION.test(b)) : undefined
  if (cond) return cond
  return explains(b, c) ? 'advice' : 'act'
}

interface Clause {
  start: number
  text: string
}

/**
 * The line cut where a clause ends: a sentence end, a spaced dash, a semicolon, a "**" mark. Never
 * inside brackets or double quotes (a said phrase holds full stops).
 */
/** The separator starting at the head of `rest`, if one does. */
const SEPARATORS = [/^[.!?]+\s+(?=[^a-z])/, /^\s+(?:-{1,2}|\u2013|\u2014)\s+/, /^;\s*/, /^\s*\*\*\s*/]
const separatorAt = (rest: string): string | undefined => SEPARATORS.map((re) => re.exec(rest)?.[0]).find((m) => m !== undefined)

/** Bracket depth and quote state after one character. */
function nesting(ch: string, at: { depth: number; quoted: boolean }, quotes: boolean): void {
  if (ch === '"' && quotes) at.quoted = !at.quoted
  else if (ch === '(' || ch === '[') at.depth++
  else if ((ch === ')' || ch === ']') && at.depth > 0) at.depth--
}

function clauses(line: string): Clause[] {
  const cuts: number[] = []
  const at = { depth: 0, quoted: false }
  const quotes = (line.match(/"/g) ?? []).length % 2 === 0
  for (let i = 0; i < line.length; i++) {
    nesting(line[i], at, quotes)
    if (at.quoted || at.depth > 0 || i === 0) continue
    const sep = separatorAt(line.slice(i))
    if (sep === undefined) continue
    cuts.push(i + sep.length)
    i += sep.length - 1
  }
  const starts = [0, ...cuts]
  return starts
    .map((start, n) => ({ start, text: line.slice(start, n + 1 < starts.length ? starts[n + 1] : line.length) }))
    .filter((c) => /[a-z0-9]/i.test(c.text))
}

/** A line's action words with the separators after them off. */
const actionWords = (s: string): string => s.replace(/[\s\u2013\u2014;,:*-]+$/, '').trim()

/** Advice words as a note: list marks and a "Note:" label off, the first letter a capital. */
function adviceWords(s: string): string {
  const t = s
    .replace(/^[\s\u2013\u2014;,:*-]+/, '')
    .replace(/^(?:notes?|n\.?b\.?|tips?|hints?)\s*:\s*/i, '')
    .trim()
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** The role of one page line, and where an action line's advice tail starts. */
export function questLineRole(text: string): QuestLineSplit {
  const line = text.trim()
  // "Quest for the Soulfire first, ending with...": a lead-in to the next line
  if (/[^.]\.\.\.$/.test(line)) return { role: 'advice', advice: adviceWords(line), ahead: true }
  const parts = clauses(line)
  const roles = parts.map((c) => clauseRole(c.text))
  let tail = roles.length
  while (tail > 0 && roles[tail - 1] !== 'act') tail--
  if (tail === 0) return { role: 'advice', advice: adviceWords(line), ahead: roles[0] === 'ahead' }
  if (tail === roles.length) return { role: 'action', action: line }
  const cut = parts[tail].start
  const action = actionWords(line.slice(0, cut))
  const advice = adviceWords(line.slice(cut))
  return action === '' || advice === '' ? { role: 'action', action: line } : { role: 'action', action, advice }
}

/** The role a step's line takes: its own stated `role` first (an AI reading), else the rules above. */
export function questStepLineRole(s: Pick<QuestStep, 'text' | 'role'>): QuestLineSplit {
  const ruled = questLineRole(s.text)
  if (s.role === 'advice') return { role: 'advice', advice: adviceWords(s.text), ahead: ruled.role === 'advice' ? ruled.ahead : false }
  if (s.role === 'action' && ruled.role === 'advice') return { role: 'action', action: s.text }
  return ruled
}

/** A step with nothing to link: it would draw a plain "Step" node. */
export const isUnlinkedStep = (s: QuestStep): boolean => stepNodeKind(s) === 'other'

/** A step a note can ride on: it draws its own node, and not a faction gate (gates are shared across quests). */
function carriesNote(s: QuestStep): boolean {
  const kind = stepNodeKind(s)
  return kind !== null && kind !== 'gate'
}

const joinNotes = (a: string | undefined, b: string): string => (a === undefined || a === '' ? b : a + ' ' + b)

interface Held {
  at: number
  part: string | undefined
  words: string
  ahead: boolean
}

const lastOf = <T,>(xs: readonly T[]): T | undefined => xs[xs.length - 1]
const anyAfter = (kept: readonly QuestStep[], order: number): QuestStep | undefined => kept.find((s) => carriesNote(s) && s.order > order)

/** The kept step an advice line's words go on: the step it follows in its part (the next one when it looks ahead or none precedes). */
function noteHome(kept: readonly QuestStep[], h: Held, all: readonly QuestStep[]): QuestStep | undefined {
  const order = all[h.at].order
  const inPart = kept.filter((s) => s.part === h.part && carriesNote(s))
  const before = inPart.filter((s) => s.order < order)
  const after = inPart.filter((s) => s.order > order)
  const prev = lastOf(before)
  const next = after[0] as QuestStep | undefined
  return (h.ahead ? (next ?? prev) : (prev ?? next)) ?? anyAfter(kept, order) ?? lastOf(kept.filter(carriesNote))
}

export interface FoldedAdvice {
  steps: QuestStep[]
  /** step id -> the folded page lines (questProse.ts) it carries, an advice line's moved onto its note's step */
  notes: Map<string, string[]>
}

/**
 * Advice lines out of the steps, their words onto a step's `note`; an action line's advice tail cut off
 * onto its own note. Only steps with nothing to link are read (`isUnlinkedStep`); every other step is
 * kept as it is. Ids never change, so a tick on a kept step still finds it. An advice line with no step
 * to ride on stays a step: nothing the page says is lost. `notes` (questProse.ts's folded lines) of an
 * advice line move with its words.
 */
export function foldAdvice(steps: readonly QuestStep[], notes: ReadonlyMap<string, string[]> = new Map()): FoldedAdvice {
  const held: Held[] = []
  const kept: QuestStep[] = []
  steps.forEach((s, at) => {
    if (!isUnlinkedStep(s)) {
      kept.push(s)
      return
    }
    const r = questStepLineRole(s)
    if (r.role === 'advice') held.push({ at, part: s.part, words: r.advice ?? s.text, ahead: r.ahead === true })
    else if (r.advice !== undefined && r.action !== undefined) kept.push({ ...s, text: r.action, note: joinNotes(s.note, r.advice) })
    else kept.push(s)
  })
  const outNotes = new Map(notes)
  if (held.length === 0) return { steps: kept, notes: outNotes }
  const out = new Map<QuestStep, QuestStep>(kept.map((s) => [s, s]))
  for (const h of held) {
    const s = steps[h.at]
    const home = noteHome(kept, h, steps)
    if (!home) {
      out.set(s, s)
      continue
    }
    const now = out.get(home) ?? home
    out.set(home, { ...now, note: joinNotes(now.note, h.words) })
    const lines = outNotes.get(s.id)
    if (lines) {
      outNotes.set(home.id, [...(outNotes.get(home.id) ?? []), ...lines])
      outNotes.delete(s.id)
    }
  }
  return { steps: [...out.keys()].sort((a, b) => a.order - b.order).map((s) => out.get(s) ?? s), notes: outNotes }
}
