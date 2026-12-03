/**
 * What a step costs or risks, read by rule with no model (plan D20): the standing changes a step
 * causes (`QuestStep.factions`) and a danger the page states for it (`QuestStep.warn`). PURE.
 *
 *   a. mob      a kill step whose NPC is ONE mob page in our data takes that page's faction hits
 *               (`MobEntry.factions` / `factionAmounts`), marked `from: 'mob'`.
 *   c. receipt  the game's receipt lines (a `facblock`, or a run of `Your faction standing with ...`
 *               lines) that sit under ONE turn-in line: the turn-in names its items or its NPC (the
 *               speaker line between them names the NPC), and exactly one give step matches. The
 *               catalog's `repeatStep` (questRepeat.ts) is such a turn-in already read.
 *   b. catalog  a quest whose steps hold exactly one give step, and no step a page-stated change,
 *               puts the catalog's hits (`QuestEntry.factions`) on it; not when the page's receipt
 *               blocks move different factions (`repeatMixed`).
 *   e. warn     a step's own line states a danger in one of a closed list of phrases (DANGER_RE),
 *               not negated: that sentence, in the page's words, at most WARN_MAX characters.
 *   f. triage   every step's `warn`, whoever wrote it, is held to questWarnTriage.ts' closed list of
 *               danger shapes: one that fails becomes a quiet `note` (or goes, when it is dialogue).
 *
 * Never a guess: a change no rule ties to one step stays on `QuestEntry.factions` only (the screen
 * says "at some step"). A step that already states `factions` or `warn` (an override's reading)
 * keeps them; the rules only fill what is absent, so running them twice changes nothing.
 * Factions and warn are settled on the FINAL steps, whoever read them (rules, AI, owner, log), so
 * they are outside `rulesHash` (questReviewCompare.ts).
 */
import type { QuestEntry, QuestFactionHit } from '../../src/shared/types'
import type { MobEntry } from '../../src/shared/mobTypes'
import { decodeFactionAmount } from '../../src/shared/mobFactionAmounts'
import type { QuestStep, QuestStepFaction } from '../../src/shared/quests/types'
import type { QuestNames } from './questNames'
import { linkTargets, parseFactionHits, stripMarkup, transclusionTargets } from './questPage'
import { nameCore } from './questReviewText'
import { withTriagedWarn } from './questWarnTriage'

/** A warn longer than this is cut (rules) or dropped (a reading: questReviewValidate.ts). */
export const WARN_MAX = 120

// ---- c. receipt lines under one turn-in -------------------------------------------------------

export interface ReceiptBlock {
  hits: QuestFactionHit[]
  /** the NPCs the turn-in names: the speaker line(s) under it, NPC links in it */
  npcs: string[]
  /** the items the turn-in line links or transcludes */
  items: string[]
  /** 0-based line of the turn-in */
  at: number
}

const BLOCK_OPEN_RE = /<div[^>]*facblock/i
const BLOCK_CLOSE_RE = /<\/div>/i
const FILLER_RE = /^\s*(?:\{\{[^{}]*\}\}\s*)*$/
const SPEAKER_RE = /^:*\s*([A-Z][^:'.!?]{1,48}?) (?:says|whispers|shouts|exclaims)\b/
const DIALOGUE_RE = /^\s*:/
const TURN_IN_RE = /\b(?:hand(?:s|ed|ing)?|giv(?:e|es|en|ing)|gave|turn(?:s|ed|ing)?[\s-]+in|turn-?ins?|return(?:s|ed|ing)?|upon)\b/i

const hitsOfLine = (line: string): QuestFactionHit[] => parseFactionHits(line)

/** The page's receipt blocks as [first, last] line pairs: each facblock, each run of receipt lines outside one. */
function blockSpans(lines: readonly string[]): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i < lines.length; i++) {
    if (BLOCK_OPEN_RE.test(lines[i])) {
      let end = i
      while (end < lines.length && !BLOCK_CLOSE_RE.test(lines[end])) end++
      out.push([i, Math.min(end, lines.length - 1)])
      i = end
    } else if (hitsOfLine(lines[i]).length > 0) {
      let end = i
      while (end + 1 < lines.length && !BLOCK_OPEN_RE.test(lines[end + 1]) && hitsOfLine(lines[end + 1]).length > 0) end++
      out.push([i, end])
      i = end
    }
  }
  return out
}

/** Up from a block: the speaker lines passed on the way, and the turn-in line, or -1 when the first real line is no turn-in. */
function turnInAbove(lines: readonly string[], start: number): { at: number; speakers: string[] } {
  const speakers: string[] = []
  for (let i = start - 1; i >= 0; i--) {
    const line = lines[i]
    if (FILLER_RE.test(line)) continue
    const speaker = SPEAKER_RE.exec(stripMarkup(line))
    if (speaker) {
      speakers.push(speaker[1].trim())
      continue
    }
    if (DIALOGUE_RE.test(line)) continue
    return { at: TURN_IN_RE.test(stripMarkup(line)) ? i : -1, speakers }
  }
  return { at: -1, speakers }
}

/** Every receipt block that sits under a turn-in line, with what that line names. */
export function receiptBlocks(wikitext: string, names: Pick<QuestNames, 'isItem' | 'isNpc'>): ReceiptBlock[] {
  const lines = wikitext.replace(/\r\n/g, '\n').split('\n')
  const out: ReceiptBlock[] = []
  for (const [start, end] of blockSpans(lines)) {
    const hits = parseFactionHits(lines.slice(start, end + 1).join('\n'))
    if (hits.length === 0) continue
    const { at, speakers } = turnInAbove(lines, start)
    if (at < 0) continue
    const targets = [...linkTargets(lines[at]), ...transclusionTargets(lines[at])]
    const items = targets.filter((t) => names.isItem(t))
    const npcs = [...speakers, ...targets.filter((t) => names.isNpc(t) && !names.isItem(t))]
    if (items.length === 0 && npcs.length === 0) continue
    out.push({ hits, npcs, items, at })
  }
  return out
}

/** The one give step a turn-in names, or -1: its items among the step's gives, its NPC the step's. */
function stepOf(steps: readonly QuestStep[], npcs: readonly string[], items: readonly string[], key: (n: string) => string): number {
  const itemKeys = new Set(items.map(key))
  const npcKeys = new Set(npcs.map(key))
  const fits = steps.flatMap((s, i) => {
    if (s.kind !== 'give') return []
    const itemsFit = itemKeys.size === 0 || (s.gives ?? []).some((g) => itemKeys.has(key(g.item)))
    const npcFits = npcKeys.size === 0 || (s.npc !== undefined && npcKeys.has(key(s.npc)))
    return itemsFit && npcFits ? [i] : []
  })
  return fits.length === 1 ? fits[0] : -1
}

const asStep = (h: QuestFactionHit): QuestStepFaction => (h.amount === undefined ? { faction: h.name, up: h.up } : { faction: h.name, up: h.up, amount: h.amount })
const factionKey = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '')

/** Several blocks' hits on one step: one per faction (a stated amount beats none); null when two disagree on the direction. */
function mergedHits(lists: readonly QuestFactionHit[][]): QuestStepFaction[] | null {
  const by = new Map<string, QuestStepFaction>()
  for (const h of lists.flat()) {
    const prev = by.get(factionKey(h.name))
    if (prev && prev.up !== h.up) return null
    if (!prev || (prev.amount === undefined && h.amount !== undefined)) by.set(factionKey(h.name), asStep(h))
  }
  return [...by.values()]
}

// ---- e. a danger the step's own line states ---------------------------------------------------

/** The closed list (measured 2026-12-02 on the steps' own lines: see QUEST_REVIEW.md). */
const DANGER_RE = /\b(?:will (?:attack|aggro)|attacks? (?:you|anyone)|kills? anyone|will kill you|kill[- ]on[- ]sight|KoS)\b/i
const NEGATION_RE = /\b(?:not|non|never|no longer|cannot|won't|isn't|aren't|doesn't|don't)\b/i
/** "If KOS, get an invis": a condition the player may be in, advice, no danger the step holds. */
const CONDITION_RE = /\bif\b[^.,;]{0,24}\bkos\b/i
const QUOTED_RE = /'[^']*'|"[^"]*"/g
/** Where the danger's clause starts (after the last of these before it) and ends (at the first after it). */
const CLAUSE_START_RE = /.*(?:[,;:]|\s--?\s|^)\s*/
const CLAUSE_END_RE = /[,;…]|\s--?\s|\s(?:and|but|so)\s/

/** The clause of `sentence` holding the danger: the words between the separators around it. */
function dangerClause(sentence: string, at: number, end: number): string {
  const head = CLAUSE_START_RE.exec(sentence.slice(0, at))?.[0].length ?? 0
  const tail = sentence.slice(end)
  const stop = CLAUSE_END_RE.exec(tail)
  return sentence.slice(head, stop ? end + stop.index : sentence.length).trim().replace(/[\s,;:-]+$/, '')
}

/** The clause of a step's line that states a danger (DANGER_RE, not negated, no "if KOS"), at most WARN_MAX characters, or undefined. */
export function ruleWarn(text: string): string | undefined {
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const bare = sentence.replace(QUOTED_RE, (q) => ' '.repeat(q.length))
    const m = DANGER_RE.exec(bare)
    if (!m || NEGATION_RE.test(bare) || CONDITION_RE.test(bare)) continue
    const clause = dangerClause(sentence, m.index, m.index + m[0].length)
    if (clause.length <= WARN_MAX) return clause
    const cut = clause.slice(0, WARN_MAX - 1)
    return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 1)).trim()}…`
  }
  return undefined
}

// ---- the page's own facts on its steps (b, c, e) ----------------------------------------------

export interface PageFacts {
  catalog: Pick<QuestEntry, 'factions' | 'repeatMixed' | 'repeatStep'>
  blocks: readonly ReceiptBlock[]
  /** an item or NPC name's key for matching (a redirect lands on its page) */
  key?: (name: string) => string
}

const pageStated = (s: QuestStep): boolean => (s.factions ?? []).some((f) => f.from !== 'mob')

/** Receipt blocks (and the catalog's repeat step) tied to the one give step each names: step index -> hits. */
function receiptHits(steps: readonly QuestStep[], facts: PageFacts): Map<number, QuestStepFaction[]> {
  const key = facts.key ?? nameCore
  const tied = new Map<number, QuestFactionHit[][]>()
  const tie = (i: number, hits: QuestFactionHit[]): void => {
    if (i >= 0) tied.set(i, [...(tied.get(i) ?? []), hits])
  }
  for (const b of facts.blocks) tie(stepOf(steps, b.npcs, b.items, key), b.hits)
  const rep = facts.catalog.repeatStep
  if (rep && rep.factions.length > 0) tie(stepOf(steps, [rep.giver], rep.items, key), rep.factions)
  const out = new Map<number, QuestStepFaction[]>()
  for (const [i, lists] of tied) {
    const merged = mergedHits(lists)
    if (merged && merged.length > 0) out.set(i, merged)
  }
  return out
}

/** Rules b, c, e and f on one quest's steps. A step's own `factions` / `warn` stand (a warn as a danger only: f); nothing is guessed. */
export function withPageFacts(steps: readonly QuestStep[], facts: PageFacts): QuestStep[] {
  const out = steps.map((s) => ({ ...s }))
  for (const [i, hits] of receiptHits(out, facts)) {
    if (!pageStated(out[i])) out[i].factions = [...hits, ...(out[i].factions ?? [])]
  }
  const gives = out.filter((s) => s.kind === 'give')
  const catalog = facts.catalog.factions ?? []
  if (gives.length === 1 && catalog.length > 0 && facts.catalog.repeatMixed !== true && !out.some(pageStated)) {
    gives[0].factions = [...catalog.map(asStep), ...(gives[0].factions ?? [])]
  }
  for (const s of out) {
    if (s.warn !== undefined) continue
    const warn = ruleWarn(s.text)
    if (warn !== undefined) s.warn = warn
  }
  return out.map(withTriagedWarn)
}

// ---- a. the killed mob's own hits -------------------------------------------------------------

/** A mob page's faction hits as step changes, marked `from: 'mob'`; an amount only when the page states one figure, no guess. */
export function mobHits(mob: Pick<MobEntry, 'factions' | 'factionAmounts'>): QuestStepFaction[] {
  return (mob.factions ?? []).map((faction, i): QuestStepFaction => {
    const hit = decodeFactionAmount(mob.factionAmounts?.[i] ?? '-')
    const one = hit.min !== undefined && hit.min === hit.max && hit.min !== 0 && hit.unconfirmed !== true
    return one ? { faction, up: hit.side === 'raises', amount: hit.min, from: 'mob' } : { faction, up: hit.side === 'raises', from: 'mob' }
  })
}

/** Rule a: each kill step takes its mob's hits for the factions it does not already name. */
export function withMobFactions(steps: readonly QuestStep[], mobOf: (npc: string) => Pick<MobEntry, 'factions' | 'factionAmounts'> | undefined): QuestStep[] {
  return steps.map((s) => {
    const mob = s.kind === 'kill' && s.npc !== undefined ? mobOf(s.npc) : undefined
    if (!mob) return s
    const named = new Set((s.factions ?? []).map((f) => factionKey(f.faction)))
    const add = mobHits(mob).filter((f) => !named.has(factionKey(f.faction)))
    return add.length === 0 ? s : { ...s, factions: [...(s.factions ?? []), ...add] }
  })
}
