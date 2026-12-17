// Display preferences never change the tracked buff instances or duration learning.
import { buffAllowAllowed, type BuffAllowPrefs } from './buffAllow'
import type { BuffsSnap } from './buffTypes'
import { timerNameKey, type BuffTimerRow } from './buffTimers'

/** Presence is checked before display filters, so hiding a permanent buff cannot mark it missing. */
export function buffOverlayRows(
  shown: BuffTimerRow[],
  buffs: BuffsSnap,
  prefs: BuffAllowPrefs
): BuffTimerRow[] {
  const rows = prefs.selfOnly ? shown.filter((row) => row.group === 'self') : [...shown]
  if (!prefs.optIn || !prefs.showMissing) return rows
  const present = new Set<string>()
  for (const buff of buffs.active) {
    if (!buff.self) continue
    for (const name of buff.candidates ?? [buff.spell]) present.add(timerNameKey(name))
  }
  const added = new Set<string>()
  for (const stat of Object.values(buffs.stats)) {
    const key = timerNameKey(stat.spell)
    if (stat.cls !== 'buff' || !buffAllowAllowed(prefs, key) || present.has(key) || added.has(key)) continue
    added.add(key)
    rows.push({
      id: `missing:${key}`, name: stat.spell, kind: 'buff', group: 'self',
      missing: true, mode: 'countdown', startedTs: 0, durationMs: 0
    })
  }
  return [...rows.filter((row) => row.group === 'self'), ...rows.filter((row) => row.group === 'target')]
}
