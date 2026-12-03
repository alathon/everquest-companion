// shared/quests/questMarks.ts — what a step costs and needs in faction, and the danger the page states
// (plan D20: "I need to know at each Kill or hand-in if I'm going to NEED faction or HURT my faction for
// that step ... It needs to be VERY obvious"). Pure: the graph node, the list row, the panel and the
// quest overlay (D30) all read these, so they never disagree.
//
//   needs   the standing the step needs (its gate kids, from `QuestStep.gate`), met / not met / unknown
//           by the player's own standing (the faction dump)
//   hurts   each faction the step lowers (`QuestStep.factions`, up false); `neededAt` when a gate
//           elsewhere in the same graph (the quest or the whole plan) needs that faction
//   helps   each faction the step raises
//   danger  `QuestStep.warn`, the page's own words
//
// A mark appears only when the data is there: no `factions`, no `warn`, no gate, no mark.

import type { QuestEntry, QuestFactionHit } from '../types'
import { factionNameKey } from '../outputs/factions'
import type { QuestGraph, QuestGraphNode } from './questGraphTypes'
import { standingFor } from './questPageView'
import { standingRank } from './questState'
import type { QuestDetailIndex } from './types'

export type QuestNeedState = 'met' | 'unmet' | 'unknown'

export interface QuestNeedMark {
  /** absent when the page names no faction ("requires Amiable") */
  faction?: string
  standing: string
  /** the player's standing, from the faction dump */
  mine?: string
  state: QuestNeedState
}

export interface QuestFactionMark {
  faction: string
  /** the signed change, when stated */
  amount?: number
  /** read from the killed mob's own data, not the quest page */
  fromMob: boolean
  /** hurts only: the highest standing a gate in the same graph needs with this faction */
  neededAt?: string
}

export interface QuestNodeMarks {
  needs: QuestNeedMark[]
  hurts: QuestFactionMark[]
  helps: QuestFactionMark[]
  danger?: string
}

export const NO_MARKS: QuestNodeMarks = { needs: [], hurts: [], helps: [] }

type Standings = Readonly<Record<string, string>>

/** Met when the player's rank reaches the needed one; unknown with no faction, no dump row, or an unread word. */
export function needState(standing: string, mine: string | undefined, named: boolean): QuestNeedState {
  const need = standingRank(standing)
  const have = standingRank(mine)
  if (!named || need < 0 || have < 0) return 'unknown'
  return have >= need ? 'met' : 'unmet'
}

/** The highest standing any gate in the graph needs with each faction, by `factionNameKey`. */
export function graphNeeds(g: Pick<QuestGraph, 'nodes'>): Map<string, string> {
  const out = new Map<string, string>()
  for (const n of g.nodes) {
    if (n.kind !== 'gate' || n.faction === undefined || n.standing === undefined) continue
    const k = factionNameKey(n.faction)
    const old = out.get(k)
    if (old === undefined || standingRank(n.standing) > standingRank(old)) out.set(k, n.standing)
  }
  return out
}

type MarkNode = Pick<QuestGraphNode, 'kids' | 'factions' | 'warn'>

/** The marks a node carries; `needed` is `graphNeeds(g)`, computed once per graph by the caller. */
export function questNodeMarks(n: MarkNode, g: Pick<QuestGraph, 'byKey'>, standings: Standings, needed: ReadonlyMap<string, string> = new Map()): QuestNodeMarks {
  const needs: QuestNeedMark[] = []
  for (const k of n.kids) {
    const kid = g.byKey.get(k)
    if (kid?.kind !== 'gate' || kid.standing === undefined) continue
    const mine = standingFor(standings, kid.faction)
    needs.push({ ...(kid.faction === undefined ? {} : { faction: kid.faction }), standing: kid.standing, ...(mine === undefined ? {} : { mine }), state: needState(kid.standing, mine, kid.faction !== undefined) })
  }
  const mark = (f: NonNullable<MarkNode['factions']>[number]): QuestFactionMark => {
    const at = f.up ? undefined : needed.get(factionNameKey(f.faction))
    return { faction: f.faction, ...(f.amount === undefined ? {} : { amount: f.amount }), fromMob: f.from === 'mob', ...(at === undefined ? {} : { neededAt: at }) }
  }
  const fs = n.factions ?? []
  const out: QuestNodeMarks = { needs, hurts: fs.filter((f) => !f.up).map(mark), helps: fs.filter((f) => f.up).map(mark) }
  if (n.warn !== undefined && n.warn !== '') out.danger = n.warn
  return out
}

/** Any mark at all. */
export const marksAny = (m: QuestNodeMarks): boolean => m.needs.length > 0 || m.hurts.length > 0 || m.helps.length > 0 || m.danger !== undefined

/** A mark the player must not miss: a faction lowered, a danger, or a standing not reached. */
export const marksLoud = (m: QuestNodeMarks): boolean => m.hurts.length > 0 || m.danger !== undefined || m.needs.some((x) => x.state === 'unmet')

const amt = (a: number | undefined): string => (a === undefined ? '' : ` (${a > 0 ? '+' : ''}${String(a)})`)

/** "Needs Knights of Truth Warmly (you: Amiable, not met)". */
export function needWords(x: QuestNeedMark): string {
  const you = x.state === 'unknown' ? (x.faction === undefined ? 'the page names no faction' : 'your standing is unknown: load a faction dump') : `you: ${x.mine ?? '?'}${x.state === 'met' ? ', met' : ', not met'}`
  return `Needs ${x.faction ?? 'a faction'} ${x.standing} (${you})`
}

/** "Lowers Knights of Truth (-15); Warmly with it is needed at another step". */
export function factionWords(x: QuestFactionMark, up: boolean): string {
  const elsewhere = x.neededAt === undefined ? '' : `; ${x.neededAt} with it is needed at another step`
  return `${up ? 'Raises' : 'Lowers'} ${x.faction}${amt(x.amount)}${x.fromMob ? " (the mob's faction)" : ''}${elsewhere}`
}

/** Every mark in words, loud ones first: the node's hover, the list row, the overlay. */
export function questMarkWords(m: QuestNodeMarks): string[] {
  return [
    ...(m.danger === undefined ? [] : [`Danger: ${m.danger}`]),
    ...m.hurts.map((x) => factionWords(x, false)),
    ...m.needs.map(needWords),
    ...m.helps.map((x) => factionWords(x, true))
  ]
}

// ---- hits the catalog states that no step carries -------------------------------------------

export interface QuestUnpinnedHits {
  lowers: QuestFactionHit[]
  raises: QuestFactionHit[]
}

/**
 * The quest's catalog hits (`QuestEntry.factions`) that no step of the quest carries: shown once as
 * "At some step of this quest", never pinned to a guessed step.
 */
export function questUnpinnedHits(q: Pick<QuestEntry, 'factions'>, steps: readonly { factions?: readonly { faction: string; up: boolean }[] }[] | undefined): QuestUnpinnedHits {
  const carried = new Set((steps ?? []).flatMap((s) => (s.factions ?? []).map((f) => `${factionNameKey(f.faction)}|${String(f.up)}`)))
  const left = (q.factions ?? []).filter((f) => !carried.has(`${factionNameKey(f.name)}|${String(f.up)}`))
  return { lowers: left.filter((f) => !f.up), raises: left.filter((f) => f.up) }
}

/** "lowers Priests of Life (-25), Knights of Truth; raises Dismal Rage", or ''. */
export function unpinnedWords(h: QuestUnpinnedHits): string {
  const list = (fs: QuestFactionHit[]): string => fs.map((f) => (f.label ?? f.name) + amt(f.amount)).join(', ')
  return [h.lowers.length > 0 ? `lowers ${list(h.lowers)}` : '', h.raises.length > 0 ? `raises ${list(h.raises)}` : ''].filter((s) => s !== '').join('; ')
}

// ---- the plan's one line ----------------------------------------------------------------------

export interface QuestFactionSummary {
  /** factions lowered anywhere in the graph (steps, then the quests' unpinned hits), each once */
  lowers: string[]
  /** each faction a gate needs, at its highest standing, with the player's */
  needs: QuestNeedMark[]
  /** per quest, the hits no step carries */
  unpinned: { page: string; hits: QuestUnpinnedHits }[]
  /** "This plan lowers: X, Y. Needs: Z Warmly (you: Amiable)." or '' */
  text: string
}

/** One line summing a graph's faction cost and needs; `who` is "This plan" or "This quest". */
export function questFactionSummary(x: { g: Pick<QuestGraph, 'nodes'>; quests: readonly QuestEntry[]; details: QuestDetailIndex; standings: Standings; who: string }): QuestFactionSummary {
  const { g, quests, details, standings, who } = x
  const lowers = new Map<string, string>()
  for (const n of g.nodes) for (const f of n.factions ?? []) if (!f.up && !lowers.has(factionNameKey(f.faction))) lowers.set(factionNameKey(f.faction), f.faction)
  const unpinned = quests.map((q) => ({ page: q.page, hits: questUnpinnedHits(q, details[q.page]?.steps) })).filter((u) => u.hits.lowers.length + u.hits.raises.length > 0)
  for (const u of unpinned) for (const f of u.hits.lowers) if (!lowers.has(factionNameKey(f.name))) lowers.set(factionNameKey(f.name), f.label ?? f.name)
  const needs = [...graphNeeds(g).entries()].map(([k, standing]) => {
    const faction = g.nodes.find((n) => n.kind === 'gate' && n.faction !== undefined && factionNameKey(n.faction) === k)?.faction ?? k
    const mine = standingFor(standings, faction)
    return { faction, standing, ...(mine === undefined ? {} : { mine }), state: needState(standing, mine, true) }
  })
  const parts = [
    lowers.size > 0 ? `${who} lowers: ${[...lowers.values()].join(', ')}.` : '',
    needs.length > 0 ? `Needs: ${needs.map((x) => `${x.faction ?? ''} ${x.standing} (you: ${x.mine ?? '?'})`).join(', ')}.` : ''
  ]
  return { lowers: [...lowers.values()], needs, unpinned, text: parts.filter((s) => s !== '').join(' ') }
}

// ---- badges: one per mark kind, the same on the node, the list row and the overlay ---------------

export type QuestMarkKind = 'danger' | 'hurts' | 'needs' | 'helps'

export interface QuestMarkBadge {
  kind: QuestMarkKind
  /** how many of this mark the step carries */
  count: number
  /** needs only: the worst of the step's needs (not met, then unknown, then met) */
  need?: QuestNeedState
  /** each mark in words (the hover, the list row) */
  words: string[]
}

const NEED_ORDER: QuestNeedState[] = ['unmet', 'unknown', 'met']

/** The step's marks as badges, loud first: danger, lowers, needs, raises. */
export function questMarkBadges(m: QuestNodeMarks): QuestMarkBadge[] {
  const out: QuestMarkBadge[] = []
  if (m.danger !== undefined) out.push({ kind: 'danger', count: 1, words: [`Danger: ${m.danger}`] })
  if (m.hurts.length > 0) out.push({ kind: 'hurts', count: m.hurts.length, words: m.hurts.map((x) => factionWords(x, false)) })
  if (m.needs.length > 0) {
    const need = NEED_ORDER.find((s) => m.needs.some((x) => x.state === s)) ?? 'unknown'
    out.push({ kind: 'needs', count: m.needs.length, need, words: m.needs.map(needWords) })
  }
  if (m.helps.length > 0) out.push({ kind: 'helps', count: m.helps.length, words: m.helps.map((x) => factionWords(x, true)) })
  return out
}

/** A badge icon's size on a node, px. */
export const QUEST_BADGE_ICON = 13

/** px a node's badge row takes: per badge the 12 px icon, a count digit when several, the 3 px gap. */
export function questBadgeRoom(badges: readonly QuestMarkBadge[]): number {
  return badges.reduce((w, b) => w + QUEST_BADGE_ICON + (b.count > 1 ? 7 : 0) + 3, 0)
}

export interface QuestMarkLine {
  kind: QuestMarkKind
  /** needs only: this need's own state */
  need?: QuestNeedState
  words: string
}

/** One line per mark, loud first (a list row, the panel, the overlay). */
export function questMarkLines(m: QuestNodeMarks): QuestMarkLine[] {
  return questMarkBadges(m).flatMap((b) =>
    b.words.map((words, i) => {
      const need = b.kind === 'needs' ? m.needs[i]?.state : undefined
      return { kind: b.kind, words, ...(need === undefined ? {} : { need }) }
    })
  )
}

/** Every node's marks, by key (one `graphNeeds` pass for the whole graph). */
export function questGraphMarks(g: Pick<QuestGraph, 'nodes' | 'byKey'>, standings: Standings): Map<string, QuestNodeMarks> {
  const needed = graphNeeds(g)
  return new Map(g.nodes.map((n) => [n.key, questNodeMarks(n, g, standings, needed)]))
}
