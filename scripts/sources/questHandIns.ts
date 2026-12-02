/**
 * `QuestEntry.requiredItems` is every item link of a page's body: turn-ins, recipe ingredients
 * and items named in a tip, mixed. This splits it. PURE.
 *
 *   handIns    items the page says to hand over:
 *              - on a page with a checklist, what its steps hand over (`gives`), nothing else;
 *              - on a page without one, what the walkthrough's instruction lines hand over and the
 *                linked items of any sentence that tells the player to hand them over (`Bring him
 *                some [[Dwarven Ale]].`), questWalkthrough.ts;
 *              - where those name none, a required item the NPC asks for by name in its own line
 *                (`... getted Nanrum three fire beetle eyes ...`).
 *   mentioned  the required items left over: not handed in, and not part of any step.
 *
 * On a page with no checklist where nothing says which items are handed over, neither list is
 * written: the split is unknown, and the tab shows `requiredItems` as it always did.
 */
import type { QuestItemNeed, QuestStep } from '../../src/shared/quests/types'
import { numberOf } from './questLine'
import { stripMarkup, titleKey } from './questPage'

const SPEAKER_RE = /^[\s:*]*.{2,60}?\s+(?:says?|shouts?|replies|responds|exclaims)\b,?\s*['"](.*)$/i
/** A word of asking in an NPC's sentence: the item named beside it is what the NPC wants. */
const ASK_RE = /\b(?:bring|return|fetch|get\w*|give|hand|find|collect|retrieve|need|require|deliver|want|seek|obtain|gather)\w*\b/i

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** An item's name as an NPC would say it: any case, a plural `s`, an article dropped. */
function spokenName(item: string): RegExp {
  const bare = item.replace(/^(?:a|an|the)\s+/i, '').replace(/\s*\([^)]*\)\s*$/, '')
  return new RegExp(String.raw`(?:\b(\w+)\s+)?\b${escapeRe(bare)}(?:e?s)?\b`, 'i')
}

/** Required items an NPC's own line asks for, with the number said before the name. */
export function speechHandIns(wikitext: string, required: readonly string[]): QuestItemNeed[] {
  const sentences: string[] = []
  for (const line of wikitext.replace(/\r\n/g, '\n').split('\n')) {
    const said = SPEAKER_RE.exec(stripMarkup(line))
    if (said) sentences.push(...said[1].split(/(?<=[.!?])\s+/).filter((s) => ASK_RE.test(s)))
  }
  const out: QuestItemNeed[] = []
  for (const item of required) {
    const pattern = spokenName(item)
    const hit = sentences.map((s) => pattern.exec(s)).find((m) => m !== null)
    if (!hit) continue
    const count = hit[1] === undefined ? undefined : numberOf(hit[1])
    out.push(count !== undefined && count > 1 ? { item, count } : { item })
  }
  return out
}

export interface HandInSplit {
  handIns?: QuestItemNeed[]
  mentioned?: string[]
}

/** The items the steps hand over, each once with its highest count, in step order. */
function givenBySteps(steps: readonly QuestStep[]): QuestItemNeed[] {
  const out = new Map<string, QuestItemNeed>()
  for (const g of steps.flatMap((s) => s.gives ?? [])) {
    const prev = out.get(titleKey(g.item))
    if (!prev || (g.count ?? 1) > (prev.count ?? 1)) out.set(titleKey(g.item), g)
  }
  return [...out.values()]
}

/** Every item a step names in any role. */
function namedBySteps(steps: readonly QuestStep[]): Set<string> {
  const out = new Set<string>()
  for (const s of steps) {
    for (const n of [...(s.gives ?? []), ...(s.needs ?? [])]) out.add(titleKey(n.item))
    for (const r of s.receives ?? []) out.add(titleKey(r))
    if (s.container !== undefined) out.add(titleKey(s.container))
  }
  return out
}

export interface HandInSources {
  required: readonly string[]
  steps: readonly QuestStep[]
  /** the steps are the page's own checklist: the whole quest, not the lines a walkthrough happened to set in bold */
  fromChecklist: boolean
  /** hand-ins the page's own sentences state (questWalkthrough.ts `proseHandIns`) */
  prose: () => QuestItemNeed[]
  /** hand-ins the NPC's lines ask for (`speechHandIns`) */
  speech: () => QuestItemNeed[]
}

/** Two lists as one, each item once with its highest count. */
function merged(a: readonly QuestItemNeed[], b: readonly QuestItemNeed[]): QuestItemNeed[] {
  const out = new Map<string, QuestItemNeed>()
  for (const n of [...a, ...b]) {
    const prev = out.get(titleKey(n.item))
    if (!prev || (n.count ?? 1) > (prev.count ?? 1)) out.set(titleKey(n.item), prev ? { ...n, item: prev.item } : n)
  }
  return [...out.values()]
}

/** What the page says is handed over: a checklist's own hand-ins; else the walkthrough's, then the NPC's asking. */
function handInsOf(src: HandInSources): QuestItemNeed[] {
  const fromSteps = givenBySteps(src.steps)
  if (src.fromChecklist) return fromSteps
  const stated = merged(fromSteps, src.prose())
  return stated.length > 0 ? stated : src.speech()
}

/** Split a quest's required items; nothing when no source says what is handed over. */
export function splitHandIns(src: HandInSources): HandInSplit {
  const handIns = handInsOf(src)
  // Without a checklist and without one stated hand-in, the rest cannot be called "only mentioned".
  if (handIns.length === 0 && !src.fromChecklist) return {}
  const taken = new Set([...handIns.map((h) => titleKey(h.item)), ...namedBySteps(src.steps)])
  const mentioned = src.required.filter((r) => !taken.has(titleKey(r)))
  const out: HandInSplit = {}
  if (handIns.length > 0) out.handIns = handIns
  if (mentioned.length > 0) out.mentioned = mentioned
  return out
}
