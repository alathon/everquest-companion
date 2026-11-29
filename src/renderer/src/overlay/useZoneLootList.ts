// useZoneLootList — the Zone & loot overlay's own list state (owner, 2026-11-28): which rows and
// groups are open, the row a /con or a kill lit, the 10-second reveal, this zone visit's kills,
// the event line under the header and the copy note. Nothing here is saved; the chips and the
// hidden and pinned mobs are the overlay config's (shared/zoneLoot.ts).
//
// NO EVENT JUMPS (owner, 2026-11-28: "the thing jumping to the mob I kill in the list is
// annoying"; then no jump on any interaction): a /con or a kill never scrolls the list, opens a row
// or unfolds a section. A con lights its row in its colour; a kill tags it and lights it briefly.

import { useEffect, useRef, useState } from 'react'
import type { ConColor } from '@shared/conColor'
import type { ZoneLootConfig } from '@shared/zoneLoot'
import { KILL_LIGHT_MS, revealFor, type ZoneLootReveal } from '@shared/zoneLootView'
import type { ZoneLootEvent } from './useZoneLootEvents'

export interface EventLine {
  what: string
  note: string
  color: ConColor | null
}

export interface ZoneLootList {
  open: ReadonlySet<string>
  openGroups: ReadonlySet<string>
  /** The lit row; `until` (ms) ends a kill's brief light, a con's stays until the next event. */
  hit: { key: string; color: ConColor | null; until?: number } | null
  reveal: ZoneLootReveal | null
  killedAt: Readonly<Record<string, number>>
  line: EventLine | null
  note: string | null
  toggleOpen: (key: string) => void
  toggleGroup: (key: string) => void
  setNote: (text: string) => void
  onEvent: (e: ZoneLootEvent) => void
  /** Called every second while something counts down: ends a reveal whose time is up. */
  tick: (now: number) => void
  /** The eye or the pin changed this mob: a reveal of it is over. */
  dropReveal: (key: string) => void
}

const flip = (set: ReadonlySet<string>, key: string): Set<string> => {
  const next = new Set(set)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  return next
}

function eventLine(e: ZoneLootEvent, zone: string): EventLine {
  if (e.kind === 'con') {
    const lvl = e.level === undefined ? '' : `Lvl ${String(e.level)}`
    const note = e.mob ? [e.color ?? '', lvl, e.mob.phFor ? `PH for ${e.mob.phFor.join(', ')}` : ''].filter((w) => w !== '').join(' · ') : `not in ${zone}'s list`
    return { what: `/con ${e.name}`, note, color: e.color }
  }
  return { what: `Slain: ${e.name}`, note: e.mob?.phFor ? `${e.mob.phFor.join(', ')} may spawn in its place` : '', color: null }
}

export function useZoneLootList(zone: string, cfg: ZoneLootConfig, filter: string): ZoneLootList {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set())
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(() => new Set())
  const [hit, setHit] = useState<ZoneLootList['hit']>(null)
  const [reveal, setReveal] = useState<ZoneLootReveal | null>(null)
  const [killedAt, setKilledAt] = useState<Record<string, number>>({})
  const [line, setLine] = useState<EventLine | null>(null)
  const [note, setNoteText] = useState<string | null>(null)
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // A new zone is a new list: its kills, lights and open rows start over.
  useEffect(() => {
    setOpen(new Set())
    setOpenGroups(new Set())
    setHit(null)
    setReveal(null)
    setKilledAt({})
    setLine(null)
  }, [zone])
  useEffect(
    () => () => {
      if (noteTimer.current !== null) clearTimeout(noteTimer.current)
    },
    []
  )

  const onEvent = (e: ZoneLootEvent): void => {
    setLine(eventLine(e, zone))
    const m = e.mob
    if (!m) {
      setHit(null)
      return
    }
    const now = Date.now()
    // One reveal at a time: the newest event's, or none when its mob is already shown. It shows in
    // the mob's own section at its sorted place, so it scrolls nothing either.
    setReveal(revealFor(m, cfg, filter, now))
    if (e.kind === 'kill') {
      setKilledAt((k) => ({ ...k, [m.key]: now }))
      setHit({ key: m.key, color: e.color, until: now + KILL_LIGHT_MS })
      return
    }
    setHit({ key: m.key, color: e.color })
  }

  return {
    open,
    openGroups,
    hit,
    reveal,
    killedAt,
    line,
    note,
    toggleOpen: (key) => setOpen((s) => flip(s, key)),
    toggleGroup: (key) => setOpenGroups((s) => flip(s, key)),
    setNote: (text) => {
      setNoteText(text)
      if (noteTimer.current !== null) clearTimeout(noteTimer.current)
      noteTimer.current = setTimeout(() => setNoteText(null), 3500)
    },
    onEvent,
    tick: (now) => {
      if (hit?.until !== undefined && hit.until <= now) setHit(null)
      if (reveal && reveal.until <= now) {
        setReveal(null)
        if (hit?.key === reveal.key) setHit(null)
      }
    },
    dropReveal: (key) => {
      if (reveal?.key === key) setReveal(null)
    }
  }
}
