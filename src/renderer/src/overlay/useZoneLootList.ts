// useZoneLootList — the Zone & loot overlay's own list state (owner, 2026-11-28): which rows and
// groups are open, the row a /con or a kill lit, the 10-second reveal, this zone visit's kills,
// the event line under the header and the copy note. Nothing here is saved; the chips and the
// hidden and pinned mobs are the overlay config's (shared/zoneLoot.ts).

import { useEffect, useRef, useState } from 'react'
import type { ConColor } from '@shared/conColor'
import type { ZoneLootConfig, ZoneLootMob } from '@shared/zoneLoot'
import { revealFor, type ZoneLootReveal } from '@shared/zoneLootView'
import type { ZoneLootEvent } from './useZoneLootEvents'

export interface EventLine {
  what: string
  note: string
  color: ConColor | null
}

export interface ZoneLootList {
  open: ReadonlySet<string>
  openGroups: ReadonlySet<string>
  hit: { key: string; color: ConColor | null } | null
  reveal: ZoneLootReveal | null
  killedAt: Readonly<Record<string, number>>
  line: EventLine | null
  note: string | null
  /** A key to scroll to and a counter, so the same mob twice scrolls twice. */
  jump: { key: string; n: number } | null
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

export function useZoneLootList(zone: string, cfg: ZoneLootConfig, filter: string, unfold: (m: ZoneLootMob) => void): ZoneLootList {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set())
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(() => new Set())
  const [hit, setHit] = useState<ZoneLootList['hit']>(null)
  const [reveal, setReveal] = useState<ZoneLootReveal | null>(null)
  const [killedAt, setKilledAt] = useState<Record<string, number>>({})
  const [line, setLine] = useState<EventLine | null>(null)
  const [note, setNoteText] = useState<string | null>(null)
  const [jump, setJump] = useState<ZoneLootList['jump']>(null)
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
    if (e.kind === 'kill') setKilledAt((k) => ({ ...k, [m.key]: now }))
    // One reveal at a time: the newest event's, or none when its mob is already shown.
    setReveal(revealFor(m, cfg, filter, now))
    unfold(m)
    setOpen((s) => new Set([...s, m.key]))
    setHit({ key: m.key, color: e.color })
    setJump((j) => ({ key: m.key, n: (j?.n ?? 0) + 1 }))
  }

  return {
    open,
    openGroups,
    hit,
    reveal,
    killedAt,
    line,
    note,
    jump,
    toggleOpen: (key) => setOpen((s) => flip(s, key)),
    toggleGroup: (key) => setOpenGroups((s) => flip(s, key)),
    setNote: (text) => {
      setNoteText(text)
      if (noteTimer.current !== null) clearTimeout(noteTimer.current)
      noteTimer.current = setTimeout(() => setNoteText(null), 3500)
    },
    onEvent,
    tick: (now) => {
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
