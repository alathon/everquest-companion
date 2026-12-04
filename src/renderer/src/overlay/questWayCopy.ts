// questWayCopy — the Quests overlay's copy-a-waypoint click (owner, 2026-12-03: "i need a little map icon
// to click and copy the /way x,y,z for npc/turnin/steps etc in the overlay"). The row's spot is the
// publisher's (shared/quests/questWay.ts: only what the quest data states); this turns it into the line
// exactly as the Zone & loot overlay does: features/maps/waypoint.ts `resolveWaypoint` (the game's
// `/waypoint`, /loc order, the height when stated, else the player's own /loc beside that NPC, else
// none), main's clipboard (`eqOverlay.writeClipboard`: Chromium's clipboard API is denied in this app),
// and the same green note at the foot (CopyNote.tsx), which also names whom and which zone it is for,
// since the path is drawn in the zone the player stands in.

import { useEffect, useRef, useState } from 'react'
import type { GapsSnap } from '../../../shared/gaps'
import type { QuestOverlayRow } from '../../../shared/quests/questOverlay'
import type { QuestWay } from '../../../shared/quests/questWay'
import { zoneShortName } from '../../../shared/zones'
import { resolveWaypoint, spotAtLoc, zNote, type CopySpot, type ZFrom } from '../features/maps/waypoint'
import { COPY_NOTE_MS } from './CopyNote'

/** The row's spot in the Maps tab's own form (map-file x / y, the height only when stated), its NPC named
 *  so the player's own /loc beside it can give a height (the Zone & loot overlay's `spotFor`). */
export function questWaySpot(way: QuestWay): CopySpot {
  return spotAtLoc({ ns: way.y, ew: way.x, ...(way.z === undefined ? {} : { z: way.z }) }, way.who)
}

/** The note after a copy: the Zone & loot overlay's words, with whom and where in brackets (the Maps
 *  tab's "Copied <line> (<what>)"). */
export function questWayNote(r: { ok: boolean; line: string; from: ZFrom; who: string; zone?: string }): string {
  if (!r.ok) return `The clipboard refused: ${r.line}`
  const what = r.zone === undefined ? r.who : `${r.who}, ${r.zone}`
  return [`Copied ${r.line} (${what})`, zNote(r.from)].filter((w) => w !== null).join('. ')
}

// `'gaps'` is GAPS_MODULE_ID, written out so the overlay does not take shared/gaps.ts's values.
const readMobLocs = async (): Promise<GapsSnap['mobLocs']> => (await window.eqOverlay.getModuleSnapshot<GapsSnap>('gaps'))?.state.mobLocs

/** The copy click and the note it leaves for COPY_NOTE_MS. */
export function useQuestWayCopy(): { note: string | null; copy: (row: QuestOverlayRow) => void } {
  const [note, setNote] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current)
    },
    []
  )
  const copy = (row: QuestOverlayRow): void => {
    const way = row.way
    if (way === undefined) return
    void resolveWaypoint(questWaySpot(way), zoneShortName(row.zone), readMobLocs).then(({ line, pick }) =>
      window.eqOverlay.writeClipboard(line).then((ok) => {
        setNote(questWayNote({ ok, line, from: pick.from, who: way.who, ...(row.zone === undefined ? {} : { zone: row.zone }) }))
        if (timer.current !== null) clearTimeout(timer.current)
        timer.current = setTimeout(() => setNote(null), COPY_NOTE_MS)
      })
    )
  }
  return { note, copy }
}
