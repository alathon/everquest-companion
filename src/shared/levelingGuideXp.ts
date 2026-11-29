// shared/levelingGuideXp.ts — XP events, divided out of the player's numbers (owner, 2026-11-28).
// Pure; no imports, so the log module and the per-climb measurement share it.
//
// WHICH LINES: since 2026-11-28 the engine marks each `(with a bonus)` experience line (`expFlag`
// bit 4). A bonus line is divided by its event's SIZE from `XP_EVENTS`; a bonus line outside every
// known event is counted and left as recorded (the UI says so). A plain line is left as recorded,
// except inside an event window that holds no bonus line at all: that stretch was folded before the
// bit existed (an older archive), so the window's dates still decide, as they did before.

/**
 * XP events, measured on the owner's log (MEASURED.md, "XP per kill": `(with a bonus)` lines only
 * on these dates; Sep 3-7 +25%, from the evening of Nov 25 +10%). Local time. The SIZE of each
 * event; whether a line carried it is the line's own bonus bit. A new event: one row.
 */
export const XP_EVENTS: readonly { from: number; to: number; factor: number }[] = [
  { from: new Date(2026, 8, 3).getTime(), to: new Date(2026, 8, 8).getTime(), factor: 1.25 },
  { from: new Date(2026, 10, 25, 20).getTime(), to: new Date(2026, 11, 1).getTime(), factor: 1.1 }
]

/** `expFlag` bit 4: the line was the `(with a bonus)` shape. */
export const EXP_BONUS = 4

/** The known event at an instant, by index, or -1. */
export function xpEventAt(ts: number): number {
  return XP_EVENTS.findIndex((e) => ts >= e.from && ts < e.to)
}

/** The event size at an instant, ignoring the line (the rule before the bonus bit). */
export function xpEventFactor(ts: number): number {
  return XP_EVENTS[xpEventAt(ts)]?.factor ?? 1
}

export interface XpBoosts {
  /** the boost to divide out of one line, by its time and `expFlag` */
  factor: (ts: number, flag: number) => number
  /** bonus lines outside every known event: left as recorded */
  unknown: number
  /** the first of them */
  unknownFirst: number | null
}

/** The boosts in a snapshot's XP column (see the header for which lines are divided). */
export function xpBoosts(snap: { expTs: readonly number[]; expFlag: readonly number[] }): XpBoosts {
  const marked = new Set<number>()
  let unknown = 0
  let unknownFirst: number | null = null
  for (let i = 0; i < snap.expTs.length; i++) {
    if (((snap.expFlag[i] ?? 0) & EXP_BONUS) === 0) continue
    const e = xpEventAt(snap.expTs[i] ?? 0)
    if (e >= 0) marked.add(e)
    else {
      unknown++
      unknownFirst ??= snap.expTs[i] ?? null
    }
  }
  const factor = (ts: number, flag: number): number => {
    const e = xpEventAt(ts)
    const size = XP_EVENTS[e]?.factor ?? 1
    if ((flag & EXP_BONUS) !== 0) return size
    return e >= 0 && !marked.has(e) ? size : 1
  }
  return { factor, unknown, unknownFirst }
}
