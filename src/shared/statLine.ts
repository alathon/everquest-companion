// statLine.ts — the one-line custom overlay's stat list (owner, 2026-11-27: "a very very small 1
// line overlay where they can just pick/choose the things they want to include").
//
// Ids, labels and the picker's three operations (toggle, move, normalize). Pure, no imports, so
// main's store, the overlay window and a node test all read the same list. The values themselves
// are computed elsewhere by the code their home surfaces already run (overlay/statLineCells.ts).
// Kept generic on purpose: an Overview widget that wants a one-value read can take an id from here.

/** Every stat the line can show, in the picker's order. */
export const STAT_LINE_IDS = ['dps', 'xp', 'aa', 'eta', 'coin', 'kills', 'motes', 'frags', 'zone', 'buff', 'respawn'] as const
export type StatLineId = (typeof STAT_LINE_IDS)[number]

/** What the line prints before each value: short, because the whole window is one line. */
export const STAT_LINE_SHORT: Readonly<Record<StatLineId, string>> = {
  dps: 'DPS',
  xp: 'XP',
  aa: 'AA',
  eta: 'Next',
  coin: 'Coin',
  kills: 'Kills',
  motes: 'Motes',
  frags: 'Frags',
  zone: 'Zone',
  buff: 'Buff',
  respawn: 'Spawn'
}

/** What the picker calls each stat: the words a player would look for. */
export const STAT_LINE_LABEL: Readonly<Record<StatLineId, string>> = {
  dps: 'Your DPS, this fight',
  xp: 'Levels per hour',
  aa: 'AA per hour',
  eta: 'Time to next level',
  coin: 'Platinum per hour',
  kills: 'Kills per hour',
  motes: 'Motes per hour',
  frags: 'Fragments of Potential per hour',
  zone: 'Current zone',
  buff: 'Next buff to run out',
  respawn: 'Next respawn here'
}

/** What a stored line that was never touched shows. */
export const STAT_LINE_DEFAULT: readonly StatLineId[] = ['dps', 'xp', 'eta']

export function isStatLineId(v: unknown): v is StatLineId {
  return typeof v === 'string' && (STAT_LINE_IDS as readonly string[]).includes(v)
}

/**
 * A stored list made safe: known ids only, each once, in the stored order. `undefined` for
 * anything that is not an array, which means "never set" (the default list). `[]` is a real
 * answer: a player who switched every stat off.
 */
export function normalizeStatLine(raw: unknown): StatLineId[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out: StatLineId[] = []
  for (const v of raw) if (isStatLineId(v) && !out.includes(v)) out.push(v)
  return out
}

/** The stats the line draws, in order. */
export function statLineIds(stored: readonly StatLineId[] | undefined): StatLineId[] {
  return [...(stored ?? STAT_LINE_DEFAULT)]
}

/** Turn a stat on (it joins the end of the line) or off. */
export function toggleStatLine(id: StatLineId, stored: readonly StatLineId[] | undefined): StatLineId[] {
  const ids = statLineIds(stored)
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
}

/** Move a shown stat one place earlier (-1) or later (+1); a stat at the end stays put. */
export function moveStatLine(id: StatLineId, dir: -1 | 1, stored: readonly StatLineId[] | undefined): StatLineId[] {
  const ids = statLineIds(stored)
  const i = ids.indexOf(id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= ids.length) return ids
  ;[ids[i], ids[j]] = [ids[j], ids[i]]
  return ids
}

/** The picker's rows: the shown stats in line order, then the rest in catalog order. */
export function statLinePickerRows(stored: readonly StatLineId[] | undefined): { id: StatLineId; on: boolean }[] {
  const ids = statLineIds(stored)
  const rest = STAT_LINE_IDS.filter((id) => !ids.includes(id))
  return [...ids.map((id) => ({ id, on: true })), ...rest.map((id) => ({ id, on: false }))]
}
