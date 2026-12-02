// shared/quests/questPageView.ts — what the quest page and its side panel draw, derived from a
// `QuestEntry`, its `QuestDetail` and the item / NPC indexes. Pure; relative imports only. Every
// helper copes with an absent detail (every field of the contract is optional).

import { factionNameKey } from '../outputs/factions'
import type { QuestEntry } from '../types'
import { QUEST_ITEM_SOURCE_ORDER } from './types'
import type {
  QuestDetail,
  QuestFactionGate,
  QuestItemInfo,
  QuestItemNeed,
  QuestItemSourceKind,
  QuestItemSourceRow,
  QuestLoc,
  QuestNpcIndex,
  QuestStep
} from './types'

const isVarious = (s: string): boolean => /^various$/i.test(s.trim())

function unique(names: readonly (string | undefined)[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const n of names) {
    const t = n?.trim() ?? ''
    if (t === '' || isVarious(t) || seen.has(t.toLowerCase())) continue
    seen.add(t.toLowerCase())
    out.push(t)
  }
  return out
}

/**
 * A name the infobox really states: not a wiki user page ("User:Jaruden"), not "None", not a sentence
 * ("None, this is a Custom Quest"). The Start card says "Not stated" otherwise.
 */
export function isStatedName(s: string | undefined): s is string {
  const t = s?.trim() ?? ''
  if (t === '' || /^user:/i.test(t) || /^(none|n\/a|unknown)\b/i.test(t)) return false
  return t.split(/\s+/).length <= 7 && !/[.!?]$/.test(t)
}

/** The quest's givers, as the infobox lists them ("A, B"), a stated position dropped. */
export function questGivers(q: Pick<QuestEntry, 'giver'>): string[] {
  return unique((q.giver ?? '').replace(/\s*\([^)]*\)/g, '').split(/,\s*/)).filter(isStatedName)
}

/** The first `max` of a list unless it is expanded, and how many more there are. */
export function capList<T>(list: readonly T[], max: number, expanded: boolean): { shown: readonly T[]; more: number } {
  if (expanded || list.length <= max) return { shown: list, more: 0 }
  return { shown: list.slice(0, max), more: list.length - max }
}

/** A position in `/loc` order: "y, x" or "y, x, z". */
export function formatQuestLoc(loc: QuestLoc | undefined): string | undefined {
  if (loc === undefined) return undefined
  const parts = [loc.y, loc.x, ...(loc.z === undefined ? [] : [loc.z])]
  return parts.map((n) => String(n)).join(', ')
}

export interface QuestStart {
  zone?: string
  givers: string[]
  /** the first giver's level, as its mob page states it */
  giverLevel?: string
  /** the giver's position in `/loc` order */
  loc?: string
}

/** Where the quest starts: the first giver's home zone (else the infobox's start zone) and its loc. */
export function questStart(q: QuestEntry, detail: QuestDetail | undefined, npcs: QuestNpcIndex): QuestStart {
  const givers = questGivers(q)
  const npc = givers[0] === undefined ? undefined : npcs[givers[0]]
  const zone = npc?.zones?.[0] ?? (isStatedName(q.startZone) ? q.startZone : undefined)
  const loc = formatQuestLoc(detail?.giverLoc ?? npc?.loc)
  return {
    givers,
    ...(zone === undefined ? {} : { zone }),
    ...(npc?.level === undefined ? {} : { giverLevel: npc.level }),
    ...(loc === undefined ? {} : { loc })
  }
}

/** The infobox's related zones, else the zones the steps name. */
export function questRelatedZones(q: QuestEntry, detail: QuestDetail | undefined): string[] {
  const listed = unique(q.relatedZones ?? [])
  return listed.length > 0 ? listed : unique((detail?.steps ?? []).map((s) => s.zone))
}

/** The infobox's related NPCs and every step NPC, at most `cap`. */
export function questRelatedNpcs(q: QuestEntry, detail: QuestDetail | undefined, cap = 14): string[] {
  return unique([...(q.relatedNpcs ?? []), ...(detail?.steps ?? []).map((s) => s.npc)]).slice(0, cap)
}

export interface QuestStepPart {
  /** absent for steps the page puts under no heading */
  part?: string
  steps: QuestStep[]
}

/** The steps in page order, grouped by part (a part keeps the place of its first step). */
export function questStepParts(steps: readonly QuestStep[] | undefined): QuestStepPart[] {
  const parts: QuestStepPart[] = []
  const byPart = new Map<string, QuestStepPart>()
  for (const s of [...(steps ?? [])].sort((a, b) => a.order - b.order)) {
    const key = s.part ?? ''
    let held = byPart.get(key)
    if (held === undefined) {
      held = s.part === undefined ? { steps: [] } : { part: s.part, steps: [] }
      byPart.set(key, held)
      parts.push(held)
    }
    held.steps.push(s)
  }
  return parts
}

/** Items an earlier step of the quest hands the player (the "From this quest" tag). */
export function itemsReceivedBefore(steps: readonly QuestStep[] | undefined, order: number): Set<string> {
  const out = new Set<string>()
  for (const s of steps ?? []) if (s.order < order) for (const r of s.receives ?? []) out.add(r)
  return out
}

export interface QuestStepsProvenance {
  /** the line beside "N of M steps done", or '' */
  text: string
  /** the line ends with a link to the wiki page */
  wikiLink: boolean
  /** a warning-tone note: the steps miss hand-ins the walkthrough names */
  partialNote?: string
  /** a small note: a review override changed details (hand-ins, gates, say lines) but not the steps */
  reviewNote?: string
}

/** The revision an override was read at (plan F4.8): `reviewRev`, else the page's own. */
const revOf = (detail: QuestDetail): string => String(detail.reviewRev ?? detail.pageRev ?? '?')

/**
 * Where a quest's steps came from, said honestly (plan D6, D16, F4.8): a walkthrough reading may miss
 * steps; an override says who made it (an AI reading, the owner from play, a game log) and at which
 * page revision.
 */
export function questStepsProvenance(detail: QuestDetail | undefined): QuestStepsProvenance {
  const partial = detail?.stepsPartial === true ? { partialNote: 'The walkthrough names more hand-ins than these steps cover. Check the wiki page.' } : {}
  switch (detail?.stepsFrom) {
    case 'checklist':
    case 'walkthrough': {
      const review = detail.reviewRev === undefined ? {} : { reviewNote: `Some details AI-read (revision ${String(detail.reviewRev)}).` }
      const text = detail.stepsFrom === 'checklist' ? "From the page's checklist" : 'Read from the walkthrough. May miss steps: check the wiki page.'
      return { text, wikiLink: detail.stepsFrom === 'walkthrough', ...partial, ...review }
    }
    case 'ai':
      return { text: `AI-read from the wiki page (revision ${revOf(detail)}). Check the wiki page.`, wikiLink: true, ...partial }
    case 'owner':
      return { text: `Set by hand from play (revision ${revOf(detail)}).`, wikiLink: false, ...partial }
    case 'log':
      return { text: `Read from a game log (revision ${revOf(detail)}).`, wikiLink: false, ...partial }
    default:
      return { text: '', wikiLink: false, ...partial }
  }
}

/** What a quest with no steps is handed: the page's hand-ins, else the required items not merely mentioned. */
export function questHandIns(q: QuestEntry, detail: QuestDetail | undefined): QuestItemNeed[] {
  if (detail?.handIns !== undefined && detail.handIns.length > 0) return detail.handIns
  const mentioned = new Set(detail?.mentioned ?? [])
  return (q.requiredItems ?? []).filter((n) => !mentioned.has(n)).map((item) => ({ item }))
}

// ---- factions ---------------------------------------------------------------------------------

/** The game's standing words, hostile first; index = rank. */
const STANDINGS = ['scowls', 'threatening', 'dubious', 'apprehensive', 'indifferent', 'amiable', 'kindly', 'warmly', 'ally']

/** A standing word's rank (`amiably` and `amiable` alike), or -1 when the word is not a standing. */
export function standingRank(word: string | undefined): number {
  const w = (word ?? '').trim().toLowerCase()
  return STANDINGS.indexOf(w === 'amiably' ? 'amiable' : w)
}

/** The player's standing with a faction, matched on the faction join key. */
export function standingFor(standings: Readonly<Record<string, string>>, faction: string | undefined): string | undefined {
  if (faction === undefined) return undefined
  const key = factionNameKey(faction)
  for (const [name, word] of Object.entries(standings)) if (factionNameKey(name) === key) return word
  return undefined
}

export interface QuestGateRow {
  gate: QuestFactionGate
  /** the player's standing, when the dump or the log states it */
  have?: string
  /** true met, false not met, null unknown (no standing, or a gate naming no faction) */
  met: boolean | null
}

/** The quest's faction gates (infobox rows first, then the steps'), each checked against `standings`. */
export function questGateRows(detail: QuestDetail | undefined, standings: Readonly<Record<string, string>>): QuestGateRow[] {
  const gates = [...(detail?.factionGates ?? []), ...(detail?.steps ?? []).flatMap((s) => (s.gate === undefined ? [] : [s.gate]))]
  const seen = new Set<string>()
  const out: QuestGateRow[] = []
  for (const gate of gates) {
    const key = `${(gate.faction ?? '').toLowerCase()}|${gate.standing.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    const have = standingFor(standings, gate.faction)
    const need = standingRank(gate.standing)
    const rank = standingRank(have)
    const met = rank < 0 || need < 0 ? null : rank >= need
    out.push({ gate, met, ...(have === undefined ? {} : { have }) })
  }
  return out
}

export interface QuestReceiptRow {
  name: string
  up: boolean
  /** signed, only when the page stated a number */
  amount?: number
  have?: string
}

/** The page's faction receipt, raises first, each with the player's standing. */
export function questReceiptRows(q: QuestEntry, standings: Readonly<Record<string, string>>): QuestReceiptRow[] {
  const hits = q.factions ?? []
  return [...hits.filter((h) => h.up), ...hits.filter((h) => !h.up)].map((h) => {
    const have = standingFor(standings, h.name)
    return { name: h.name, up: h.up, ...(h.amount === undefined ? {} : { amount: h.amount }), ...(have === undefined ? {} : { have }) }
  })
}

// ---- item sources -----------------------------------------------------------------------------

const GROUP_TITLE: Record<QuestItemSourceKind, string> = {
  dropped: 'Dropped by',
  purchased: 'Sold by',
  crafted: 'Crafted',
  questReward: 'Quest reward from',
  foraged: 'Foraged',
  groundSpawn: 'Ground spawn'
}

export interface QuestSourceGroup {
  kind: QuestItemSourceKind
  title: string
  rows: QuestItemSourceRow[]
  /** sources our data holds beyond the rows listed */
  more: number
}

/** An item's sources grouped by kind, in the fixed order. */
export function questItemSourceGroups(info: QuestItemInfo | undefined): QuestSourceGroup[] {
  if (info === undefined) return []
  const out: QuestSourceGroup[] = []
  for (const kind of QUEST_ITEM_SOURCE_ORDER) {
    const rows = info.sources.filter((s) => s.kind === kind)
    const total = Math.max(info.counts?.[kind] ?? 0, rows.length)
    if (total === 0 && !(kind === 'crafted' && info.recipe !== undefined)) continue
    out.push({ kind, title: GROUP_TITLE[kind], rows, more: total - rows.length })
  }
  return out
}

/** What a say line copies: the game command. */
export function questSayCommand(say: string): string {
  return `/say ${say.trim()}`
}
