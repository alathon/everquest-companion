// shared/quests/questText.ts — a graph node's three display lines and its list verb (the mockup's
// `nodeText` and `stepVerb`). Pure.

import { questItemSourceLine } from './questItemTags'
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

/** The NPC's place line: main zone (+ level for a kill), else the node's own zone. */
function place(n: QuestGraphNode, ctx: TextCtx, withLevel: boolean): string {
  const npc = n.npc ? ctx.npcs[n.npc] : undefined
  const zone = npc?.zones?.[0] ?? n.zone ?? ''
  return zone + (withLevel && npc?.level ? ' · L' + npc.level : '')
}

/** What a kid is called inside its parent's verb line. */
export function kidLabel(k: QuestGraphNode): string {
  if (k.kind === 'coin') return k.coin ?? ''
  if (k.kind === 'quest') return k.item ?? k.quest ?? ''
  return k.item ?? k.text ?? ''
}

const HOW_LABEL = { Buy: 'Purchased', Loot: 'Dropped' }

/** "Dropped · Xicotl +2"; a get/buy step's own vendor or mob when our data has no source. */
export function itemSourceLine(n: QuestGraphNode, items: QuestItemIndex): string {
  const info = n.item ? items[n.item] : undefined
  const line = questItemSourceLine(info)
  if (!n.from || info?.sources.length) return line
  return (n.how ? HOW_LABEL[n.how] : 'Get') + ' · ' + n.from
}

function itemLines(n: QuestGraphNode, ctx: TextCtx): Lines {
  const parts = itemSourceLine(n, ctx.items).split(' · ')
  const recipe = n.expandable ? (n.open ? '  ▾ recipe' : '  ▸ recipe') : ''
  return [parts[0] + recipe, (n.item ?? '') + times(n.need), parts.slice(1).join(' · ')]
}

function handLines(n: QuestGraphNode, ctx: TextCtx, kids: readonly QuestGraphNode[]): Lines {
  const to = n.npc ? 'give to ' + n.npc : 'give'
  const given = kids.filter((k) => k.kind !== 'gate').map(kidLabel).join(' + ')
  const name = n.item ?? (given || n.text) ?? ''
  return [n.depth === 0 ? 'Final: ' + to : 'G' + to.slice(1), name + times(n.need), place(n, ctx, false)]
}

const nameOf = (n: QuestGraphNode): string => (n.item ?? n.text ?? '') + times(n.need)

const LINES: Record<QuestNodeKind, (n: QuestGraphNode, ctx: TextCtx, kids: readonly QuestGraphNode[]) => Lines> = {
  hand: handLines,
  kill: (n, ctx) => ['Kill ' + (n.npc ?? ''), nameOf(n), place(n, ctx, true)],
  combine: (n) => ['Combine' + (n.container ? ' in ' + n.container : ''), nameOf(n), n.zone ?? ''],
  gate: (n, ctx) => ['Faction', (n.faction ?? 'Standing') + ': ' + (n.standing ?? ''), 'You: ' + (ctx.standingOf(n.faction) ?? '?')],
  quest: (n) => ['Quest · ' + (n.open ? 'click to fold' : 'click to expand'), n.quest ?? '', n.item ? 'gives ' + n.item : 'do it first'],
  coin: (n) => ['Coin', n.coin ?? '', ''],
  talk: (n, ctx) => ['Talk to ' + (n.npc ?? ''), n.say ? '"' + n.say + '"' : nameOf(n), place(n, ctx, false)],
  other: (n) => ['Step', n.text ?? '', n.zone ?? ''],
  item: itemLines
}

/** The three lines a graph node shows: what kind of step, the name, the place. */
export function nodeLines(n: QuestGraphNode, ctx: TextCtx, kids: readonly QuestGraphNode[]): Lines {
  return LINES[n.kind](n, ctx, kids)
}

const talkVerb = (n: QuestGraphNode): string => 'Talk to ' + (n.npc ?? 'the NPC') + (n.say ? ' (say "' + n.say + '")' : '')

function giveVerb(n: QuestGraphNode, kids: readonly QuestGraphNode[]): string {
  const given = kids
    .map((k, i) => ({ k, count: n.kidCounts[i] ?? 1 }))
    .filter(({ k }) => k.kind !== 'gate')
    .map(({ k, count }) => kidLabel(k) + times(count))
  if (given.length) return 'Give ' + given.join(' + ') + ' to ' + (n.npc ?? 'the NPC')
  return talkVerb(n)
}

const VERBS: Record<QuestNodeKind, (n: QuestGraphNode, kids: readonly QuestGraphNode[]) => string> = {
  hand: giveVerb,
  talk: talkVerb,
  kill: (n) => 'Kill ' + (n.npc ?? '') + (n.item ? ' for ' + n.item : ''),
  combine: (n) => 'Combine' + (n.container ? ' in ' + n.container : '') + ' → ' + (n.item ?? ''),
  gate: (n) => 'Raise ' + (n.faction ?? 'the faction') + ' to ' + (n.standing ?? ''),
  coin: (n) => 'Bring ' + (n.coin ?? ''),
  quest: (n) => 'Quest: ' + (n.quest ?? ''),
  other: (n) => n.text ?? '',
  item: (n) => (n.how ?? 'Get') + ' ' + (n.item ?? '') + times(n.need) + (n.from ? ' from ' + n.from : '')
}

/** The list view's one line for a node ("Give Note + Testimony to Brother Hayle", "Buy Cloth Shirt from X"). */
export function nodeVerb(n: QuestGraphNode, kids: readonly QuestGraphNode[]): string {
  return VERBS[n.kind](n, kids)
}
