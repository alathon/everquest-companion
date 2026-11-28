// dropObsLive — the "Send my loot to the wiki" status shared between the Preferences card and the
// optional title-bar item (requirements/drop-db-submit.md, 2026-11-28 row), and the switch that
// puts that item in the title bar.
//
// ONE SOURCE. Both read `window.eq.dropObsStatus()`, the status the card always polled; nothing is
// counted again and nothing new goes to the network. Whichever reads it publishes here, so while
// the card is open (it asks every 5 s) the title bar asks for nothing of its own.
//
// THE SWITCH is this machine's choice, in localStorage like the other view choices (`eq.view`):
// off unless the player turns it on. Main needs no part of it: the item only reads a status main
// already answers.

import { useEffect, useSyncExternalStore } from 'react'
import type { DropObsStatus } from '@shared/dropObs'

const KEY = 'eq.dropObs.titleBar'

/** How often the title bar asks while it is on and the card is not asking for it. A batch goes
 *  every 30 s (main/dropObs/drain.ts), so asking more often would show the same count twice. */
export const TITLE_POLL_MS = 30_000

const listeners = new Set<() => void>()
const notify = (): void => listeners.forEach((l) => l())
const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

function readSwitch(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

let inTitleBar = readSwitch()
let latest: { st: DropObsStatus; at: number } | null = null

/** Whether the player put the sending progress in the title bar. Off by default. */
export function useDropObsInTitleBar(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, () => inTitleBar)
  return [on, setDropObsInTitleBar]
}

export function setDropObsInTitleBar(on: boolean): void {
  inTitleBar = on
  try {
    if (on) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    // A blocked store keeps the choice for this session only.
  }
  notify()
}

/** The card hands every status it reads to the title bar. */
export function publishDropObsStatus(st: DropObsStatus): void {
  latest = { st, at: Date.now() }
  notify()
}

/**
 * The newest status for the title bar, asked for only while `enabled`, and only when nobody else
 * read it within `TITLE_POLL_MS`. Null until the first read lands.
 */
export function useDropObsLiveStatus(enabled: boolean): DropObsStatus | null {
  const st = useSyncExternalStore(subscribe, () => latest?.st ?? null)
  useEffect(() => {
    if (!enabled) return undefined
    let live = true
    const ask = (): void => {
      if (latest !== null && Date.now() - latest.at < TITLE_POLL_MS - 1000) return
      void window.eq.dropObsStatus().then((s) => live && publishDropObsStatus(s))
    }
    ask()
    const t = setInterval(ask, TITLE_POLL_MS)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [enabled])
  return enabled ? st : null
}
