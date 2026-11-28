// The Sky quest overlay's one persisted knob (sky-quest-overlay): whether it draws item icons.
// Rebuilt rather than trusted, like the XP window's knobs beside it: only that kind keeps it, and
// only as a real boolean. Absent means on. Below it, the stat line's list (owner, 2026-11-27).

import type { OverlayConfig, OverlayKind } from '../shared/types'
import { normalizeStatLine } from '../shared/statLine'

export function applySkyQuestsKnob(kind: OverlayKind, next: OverlayConfig): void {
  if (kind === 'skyQuests' && typeof next.skyIcons === 'boolean') return
  delete next.skyIcons
}

/** The one-line overlay's stat list (owner, 2026-11-27): known ids only, on that kind only. */
export function applyStatLineKnob(kind: OverlayKind, next: OverlayConfig): void {
  const ids = normalizeStatLine(next.lineStats)
  if (kind === 'statLine' && ids) next.lineStats = ids
  else delete next.lineStats
}
