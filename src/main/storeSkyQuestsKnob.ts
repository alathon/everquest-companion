// The Sky quest overlay's one persisted knob (sky-quest-overlay): whether it draws item icons.
// Rebuilt rather than trusted, like the XP window's knobs beside it: only that kind keeps it, and
// only as a real boolean. Absent means on. Below it, the stat line's list (owner, 2026-11-27).

import type { OverlayConfig, OverlayKind } from '../shared/types'
import { normalizeStatLine } from '../shared/statLine'

export function applySkyQuestsKnob(kind: OverlayKind, next: OverlayConfig): void {
  if (kind === 'skyQuests' && typeof next.skyIcons === 'boolean') return
  delete next.skyIcons
}

/** The quest overlay's knobs (plan D30, amended 2026-12-02): its sort, its Ready, Focus and Status
 *  switches, on that kind only, each only as a value it can hold. Absent means the default
 *  (shared/quests/questOverlayView.ts `readQuestOverlayKnobs`). */
export function applyQuestOverlayKnobs(kind: OverlayKind, next: OverlayConfig): void {
  const o: unknown = next.questOverlay
  delete next.questOverlay
  if (kind !== 'quests' || typeof o !== 'object' || o === null) return
  const { sort, ready, focus, status, here, collapsed, revealed } = o as Record<string, unknown>
  const pages = (v: unknown): string[] => (Array.isArray(v) ? v.filter((p): p is string => typeof p === 'string' && p !== '').slice(0, 100) : [])
  next.questOverlay = {
    ...(sort === 'zone' || sort === 'next' ? { sort } : {}),
    ...(typeof ready === 'boolean' ? { ready } : {}),
    ...(typeof focus === 'boolean' ? { focus } : {}),
    ...(typeof status === 'boolean' ? { status } : {}),
    ...(typeof here === 'boolean' ? { here } : {}),
    ...(Array.isArray(collapsed) ? { collapsed: pages(collapsed) } : {}),
    ...(Array.isArray(revealed) ? { revealed: pages(revealed) } : {})
  }
}

/** The one-line overlay's stat list (owner, 2026-11-27): known ids only, on that kind only. */
export function applyStatLineKnob(kind: OverlayKind, next: OverlayConfig): void {
  const ids = normalizeStatLine(next.lineStats)
  if (kind === 'statLine' && ids) next.lineStats = ids
  else delete next.lineStats
}
