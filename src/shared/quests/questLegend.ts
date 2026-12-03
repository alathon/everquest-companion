// shared/quests/questLegend.ts — the graph legend as data (plan D20: "maybe even a default legend they
// can alter for these colors/borders/icons? The existing legend is a bit too similar"). Every mark has
// a FIXED shape (so two marks never look alike, and colour alone never carries the meaning: colour-
// blind players read the shape) and an EDITABLE colour, picked from one fixed palette whose every
// colour holds contrast on the dark node grounds (tests/questsLegend.test.mts measures it). Pure.

import { mixHex } from './questGraphView'

/** Every mark the legend names: the step kinds, the states, and the faction / danger marks. */
export type QuestMarkId = 'hand' | 'kill' | 'item' | 'gate' | 'quest' | 'coin' | 'done' | 'held' | 'ready' | 'needs' | 'hurts' | 'helps' | 'danger' | 'note'

/** How a mark is drawn. Fixed per mark: only its colour can change. */
export type QuestMarkShape =
  /** a bar down the node's left edge */
  | 'barLeft'
  /** a bar down the left edge and a crossed-swords glyph */
  | 'barCross'
  /** a plain node */
  | 'plain'
  /** a dashed border */
  | 'dashed'
  /** a double border */
  | 'double'
  /** a solid border with a coin glyph */
  | 'coin'
  /** a tinted fill and a ticked box */
  | 'fill'
  /** a solid border and the word held */
  | 'border'
  /** a ring outside the node and the word ready */
  | 'ring'
  /** a diamond: filled met, hollow with ! not met, hollow with ? unknown */
  | 'diamond'
  /** a downward triangle, and a bar under the node */
  | 'triangleDown'
  /** an upward triangle */
  | 'triangleUp'
  /** an octagon with !, and a dashed ring outside the node */
  | 'octagon'
  /** a small hollow circle with i: a quiet note, never marked on the node itself */
  | 'info'

export interface QuestLegendEntry {
  id: QuestMarkId
  label: string
  group: 'step' | 'state' | 'faction'
  shape: QuestMarkShape
  /** the legend's hover: what the mark means */
  hint: string
}

export const QUEST_LEGEND: readonly QuestLegendEntry[] = [
  { id: 'hand', label: 'hand-in', group: 'step', shape: 'barLeft', hint: 'Give items to an NPC' },
  { id: 'kill', label: 'kill', group: 'step', shape: 'barCross', hint: 'Kill a named mob' },
  { id: 'item', label: 'get an item', group: 'step', shape: 'plain', hint: 'Buy, loot or make an item' },
  { id: 'gate', label: 'faction standing', group: 'step', shape: 'dashed', hint: 'A standing to reach first' },
  { id: 'quest', label: 'quest first', group: 'step', shape: 'double', hint: 'Another quest to do first' },
  { id: 'coin', label: 'coin', group: 'step', shape: 'coin', hint: 'Coin to bring' },
  { id: 'done', label: 'done', group: 'state', shape: 'fill', hint: 'Done: ticked, or proved by your log' },
  { id: 'held', label: 'held / met', group: 'state', shape: 'border', hint: 'You hold the item, or your standing is reached' },
  { id: 'ready', label: 'ready', group: 'state', shape: 'ring', hint: 'Everything this step needs is done or held' },
  { id: 'needs', label: 'needs standing', group: 'faction', shape: 'diamond', hint: 'The step needs a faction standing: filled when you have it, ! when you do not, ? when unknown' },
  { id: 'hurts', label: 'lowers faction', group: 'faction', shape: 'triangleDown', hint: 'The step lowers a faction' },
  { id: 'helps', label: 'raises faction', group: 'faction', shape: 'triangleUp', hint: 'The step raises a faction' },
  { id: 'danger', label: 'danger', group: 'faction', shape: 'octagon', hint: 'The page warns of a danger at this step' },
  { id: 'note', label: 'note', group: 'faction', shape: 'info', hint: 'A tip the page gives for this step (no danger): hover the step or open it to read it' }
]

export const QUEST_LEGEND_GROUPS: readonly { id: QuestLegendEntry['group']; title: string }[] = [
  { id: 'step', title: 'Steps' },
  { id: 'state', title: 'State' },
  { id: 'faction', title: 'Faction, danger, note' }
]

/** The legend in its three groups, in order. */
export function questLegendGroups(): { id: QuestLegendEntry['group']; title: string; entries: QuestLegendEntry[] }[] {
  return QUEST_LEGEND_GROUPS.map((g) => ({ ...g, entries: QUEST_LEGEND.filter((e) => e.group === g.id) }))
}

/** The colours a player may pick from: each holds contrast against every node ground below. */
export const QUEST_PALETTE: readonly { name: string; hex: string }[] = [
  { name: 'Gold', hex: '#d9b25f' },
  { name: 'Amber', hex: '#e0a94a' },
  { name: 'Orange', hex: '#ff8a3d' },
  { name: 'Red', hex: '#ff5c6c' },
  { name: 'Coral', hex: '#e07a6a' },
  { name: 'Pink', hex: '#ff79c6' },
  { name: 'Violet', hex: '#b39ddb' },
  { name: 'Periwinkle', hex: '#8fa8ff' },
  { name: 'Sky', hex: '#6fb3d2' },
  { name: 'Teal', hex: '#5fc4b8' },
  { name: 'Green', hex: '#5fbf72' },
  { name: 'Lime', hex: '#c3e88d' },
  { name: 'Silver', hex: '#c8cdd6' }
]

export type QuestMarkColors = Record<QuestMarkId, string>

export const QUEST_MARK_DEFAULTS: QuestMarkColors = {
  hand: '#6fb3d2',
  kill: '#b39ddb',
  item: '#c8cdd6',
  gate: '#5fc4b8',
  quest: '#d9b25f',
  coin: '#e0a94a',
  done: '#5fbf72',
  held: '#5fbf72',
  ready: '#d9b25f',
  needs: '#ff79c6',
  hurts: '#ff5c6c',
  helps: '#c3e88d',
  danger: '#ff8a3d',
  note: '#c8cdd6'
}

/** The dark theme's node grounds (theme.ts `background.paper`, and the done / reward tints over it). */
const PAPER = '#171a21'
export const QUEST_NODE_GROUNDS: readonly string[] = [PAPER, mixHex(PAPER, '#5fbf72', 0.1), mixHex(PAPER, '#d9b25f', 0.1), mixHex('#0f1115', PAPER, 0.4)]

/**
 * A finished step's text (owner, 2026-12-02: "thoughts about making the DONE items dimm except the
 * border/held/checkbox?"): dimmer so the eye lands on what is open, still information, so each holds
 * 3:1 or more on every node ground (title 4.48 at worst, the kind / place lines 3.42; the test
 * measures it). The border, the state word, the Done box and the marks are not dimmed.
 */
export const QUEST_DIM_TEXT = { title: '#8a8f99', sub: '#767b85' } as const

/** Nothing left to do on the step: done, held or met (the states that wear the finished border). */
export const questNodeFinished = (state: string): boolean => state === 'done' || state === 'held' || state === 'met'

const PALETTE_HEX = new Set(QUEST_PALETTE.map((p) => p.hex))

/** Where the player's picks are kept: a per-install view choice, like the app's other `eq.*` keys. */
export const QUEST_MARK_COLORS_KEY = 'eq.questMarkColors'

/** The stored picks over the defaults; anything not a palette colour, or not a mark, is ignored. */
export function readMarkColors(raw: string | null): QuestMarkColors {
  const out = { ...QUEST_MARK_DEFAULTS }
  if (raw === null || raw === '') return out
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return out
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return out
  for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
    if (k in out && typeof v === 'string' && PALETTE_HEX.has(v.toLowerCase())) out[k as QuestMarkId] = v.toLowerCase()
  }
  return out
}

/** What is stored: only the picks that differ from the defaults ('' when none, so the key can go). */
export function writeMarkColors(c: QuestMarkColors): string {
  const diff = Object.fromEntries(Object.entries(c).filter(([k, v]) => QUEST_MARK_DEFAULTS[k as QuestMarkId] !== v))
  return Object.keys(diff).length === 0 ? '' : JSON.stringify(diff)
}

function luminance(hex: string): number {
  const v = Number.parseInt(hex.replace('#', ''), 16)
  const ch = (c: number): number => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * ch((v >> 16) & 255) + 0.7152 * ch((v >> 8) & 255) + 0.0722 * ch(v & 255)
}

/** WCAG contrast ratio of two `#rrggbb` colours (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
