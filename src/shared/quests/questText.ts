// shared/quests/questText.ts — a graph node's three display lines and its list verb (the mockup's
// `nodeText` and `stepVerb`). Pure.

import { questItemSourceCount, questItemSourceLine } from './questItemTags'
import { zoneDisplay } from './questZone'
import type { QuestGraphNode, QuestNodeKind } from './questGraphTypes'
import type { QuestItemIndex, QuestNpcIndex } from './types'

export interface TextCtx {
  items: QuestItemIndex
  npcs: QuestNpcIndex
  /** the player's standing for a gate's faction */
  standingOf: (faction: string | undefined) => string | undefined
}

type Lines = [string, string, string]

const times = (n: number): string => (n > 1 ? ` ×${n}` : '')

/** A long line cut at a word to at most `max` characters, with an ellipsis; short lines as they are. */
export function shortTitle(text: string, max = 48): string {
  const t = text.trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max - 1)
  const at = cut.lastIndexOf(' ')
  return (at > max / 2 ? cut.slice(0, at) : cut).replace(/[\s,;:.]+$/, '') + '…'
}

/** The place line: the node's unified zone (+ the NPC's level for a kill). */
function place(n: QuestGraphNode, ctx: TextCtx, withLevel: boolean): string {
  const npc = n.npc ? ctx.npcs[n.npc] : undefined
  const zone = n.zone ?? zoneDisplay(npc?.zones?.[0]) ?? ''
  return zone + (withLevel && npc?.level ? ' · L' + npc.level : '')
}

const HOW_LABEL = { Buy: 'Purchased', Loot: 'Dropped' }

/**
 * "Dropped · Xicotl +2". ONE RULE for how an item is got: the pick the node carries (a step's own vendor
 * or mob, or the zone rule's vendor in a zone the route visits) wins, so the node, the Next tile, the
 * list verb and the panel agree; the item's first source otherwise. The other sources are one click
 * away in the item panel.
 */
export function itemSourceLine(n: QuestGraphNode, items: QuestItemIndex): string {
  const info = n.item ? items[n.item] : undefined
  if (!n.from) return questItemSourceLine(info)
  const kind = n.how === 'Buy' ? 'purchased' : 'dropped'
  const more = info ? questItemSourceCount(info, kind) - 1 : 0
  return (n.how ? HOW_LABEL[n.how] : 'Get') + ' · ' + n.from + (more > 0 ? ` +${String(more)}` : '')
}

function itemLines(n: QuestGraphNode, ctx: TextCtx): Lines {
  const parts = itemSourceLine(n, ctx.items).split(' · ')
  const recipe = n.expandable ? (n.open ? '  ▾ recipe' : '  ▸ recipe') : ''
  return [parts[0] + recipe, (n.item ?? '') + times(n.need), parts.slice(1).join(' · ')]
}

/** A quest root's name: its reward, "+N more" when the quest gives several. */
export function rewardName(n: Pick<QuestGraphNode, 'rewards' | 'item'>): string | undefined {
  const r = n.rewards ?? []
  if (!r.length) return n.item
  return r[0] + (r.length > 1 ? ` +${String(r.length - 1)} more` : '')
}

/** What the step hands over, by the step's own `gives` (its other kids are things to do first). */
export function givenLabel(n: Pick<QuestGraphNode, 'gives'>, withCounts: boolean): string {
  return (n.gives ?? []).map((g) => g.item + (withCounts ? times(g.count ?? 1) : '')).join(' + ')
}

const FINAL_MAX = 26

/** A root with no reward, hand-in or line: "Talk to <giver>", else the quest's page. */
function rootFallback(n: QuestGraphNode): string {
  if (n.npc) return 'Talk to ' + n.npc
  return n.key.startsWith('r:') ? n.key.slice(2) : ''
}

function handLines(n: QuestGraphNode, ctx: TextCtx): Lines {
  const final = n.depth === 0 || n.rewards !== undefined
  const head = final ? (n.npc && n.npc.length <= FINAL_MAX - 7 ? 'Final: ' + n.npc : 'Final hand-in') : n.npc ? 'Give to ' + n.npc : 'Hand in'
  const name = (final ? rewardName(n) : undefined) ?? n.item ?? (givenLabel(n, false) || n.text) ?? rootFallback(n)
  return [head, shortTitle(name) + times(n.need), place(n, ctx, false)]
}

/** A kill's name line: every item it drops ("Miragul's Robe + Miragul's Head"), else the step's line. */
const killName = (n: QuestGraphNode): string =>
  n.yields && n.yields.length > 1 ? shortTitle(n.yields.join(' + ')) + times(n.need) : nameOf(n)

const nameOf = (n: QuestGraphNode): string => shortTitle(n.item ?? n.text ?? '') + times(n.need)

const LINES: Record<QuestNodeKind, (n: QuestGraphNode, ctx: TextCtx, kids: readonly QuestGraphNode[]) => Lines> = {
  hand: handLines,
  kill: (n, ctx) => [n.npc ? 'Kill ' + n.npc : 'Kill', killName(n), place(n, ctx, true)],
  combine: (n) => ['Combine' + (n.container ? ' in ' + n.container : ''), nameOf(n), n.zone ?? ''],
  gate: (n, ctx) => ['Faction', (n.faction ?? 'Standing') + ': ' + (n.standing ?? ''), 'You: ' + (ctx.standingOf(n.faction) ?? '?')],
  quest: (n) => ['Quest · ' + (n.open ? 'click to fold' : 'click to expand'), n.quest ?? '', n.item ? 'gives ' + n.item : 'do it first'],
  coin: (n) => ['Coin', n.coin ?? '', ''],
  talk: (n, ctx) => ['Talk to ' + (n.npc ?? ''), n.say ? '"' + n.say + '"' : nameOf(n), place(n, ctx, false)],
  other: (n) => ['Step', shortTitle(n.text ?? ''), n.zone ?? ''],
  item: itemLines
}

/** The three lines a graph node shows: what kind of step, the name, the place. */
export function nodeLines(n: QuestGraphNode, ctx: TextCtx, kids: readonly QuestGraphNode[]): Lines {
  return LINES[n.kind](n, ctx, kids)
}

const talkVerb = (n: QuestGraphNode): string => 'Talk to ' + (n.npc ?? 'the NPC') + (n.say ? ' (say "' + n.say + '")' : '')

/** The coin a hand-in takes: its coin kids' words ("1000 platinum"), the graph's separate Coin nodes. */
const coinsOf = (kids: readonly QuestGraphNode[]): string[] => kids.flatMap((k) => (k.kind === 'coin' && k.coin ? [k.coin] : []))

/** "Give 1000 platinum + Torn, burnt book to Rysva To`Biath": the coin first, then the step's own `gives`. */
function giveVerb(n: QuestGraphNode, kids: readonly QuestGraphNode[]): string {
  const items = givenLabel(n, true)
  const given = [...coinsOf(kids), ...(items ? [items] : [])].join(' + ')
  const reward = !items && n.rewards !== undefined && n.item ? ' for ' + n.item : ''
  if (given) return 'Give ' + given + ' to ' + (n.npc ?? 'the NPC') + reward
  if (n.rewards !== undefined && n.npc) return 'Hand in to ' + n.npc + (n.item ? ' for ' + n.item : '')
  return talkVerb(n)
}

/** Who a coin is for: the NPC of the step it feeds (else that step's item), "+N more" past the first; a bare line names none. */
function coinFor(parents: readonly QuestGraphNode[]): string {
  const names = [...new Set(parents.flatMap((p) => p.npc ?? p.item ?? []))]
  if (!names.length) return ''
  return ' for ' + names[0] + (names.length > 1 ? ` +${String(names.length - 1)} more` : '')
}

const VERBS: Record<QuestNodeKind, (n: QuestGraphNode, kids: readonly QuestGraphNode[], parents: readonly QuestGraphNode[]) => string> = {
  hand: giveVerb,
  talk: talkVerb,
  kill: (n) => (n.npc ? 'Kill ' + n.npc : shortTitle(n.text ?? 'Kill', 90)) + (n.yields?.length ? ' for ' + n.yields.join(' + ') : n.item ? ' for ' + n.item : ''),
  combine: (n) => 'Combine' + (n.container ? ' in ' + n.container : '') + ' → ' + (n.item ?? ''),
  gate: (n) => 'Raise ' + (n.faction ?? 'the faction') + ' to ' + (n.standing ?? ''),
  coin: (n, _kids, parents) => 'Bring ' + (n.coin ?? '') + coinFor(parents),
  quest: (n) => 'Quest: ' + (n.quest ?? ''),
  other: (n) => shortTitle(n.text ?? '', 90),
  item: (n) => (n.how ?? 'Get') + ' ' + (n.item ?? '') + times(n.need) + (n.from ? ' from ' + n.from : '')
}

/**
 * The list view's one line for a node ("Give Note + Testimony to Brother Hayle", "Buy Cloth Shirt from X").
 * A hand-in names the coin it takes; a coin names the step it is for (`parents`: the nodes it feeds).
 */
export function nodeVerb(n: QuestGraphNode, kids: readonly QuestGraphNode[], parents: readonly QuestGraphNode[] = []): string {
  return VERBS[n.kind](n, kids, parents)
}
