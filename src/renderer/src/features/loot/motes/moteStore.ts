// motes/moteStore.ts — the mote calculator's two shared values (shared/moteCalcState.ts): the player's choices, and the
// feed of counts and points. Each is one localStorage key the main window and the overlay both see, so a step pressed on
// the overlay moves the Motes section and the other way round. A write reaches this window's readers at once and the
// other window's by the browser's `storage` event. MUI-free, relative imports: the overlay bundle takes it.

import { useSyncExternalStore } from 'react'
import { MOTE_CALC_KEY, MOTE_FEED_KEY, moteCalcFor, parseMoteCalc, parseMoteFeed, type MoteCalcState, type MoteFeed } from '../../../../../shared/moteCalcState'

interface SharedValue<T> {
  get: () => T
  set: (next: (now: T) => T) => void
  use: () => T
}

function sharedValue<T>(key: string, parse: (raw: string | null) => T): SharedValue<T> {
  const listeners = new Set<() => void>()
  let raw: string | null | undefined
  let value: T
  const read = (): string | null => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  }
  /** Take what storage holds now; whether it moved. */
  const pull = (): boolean => {
    const now = read()
    if (raw !== undefined && now === raw) return false
    raw = now
    value = parse(now)
    return true
  }
  const tell = (): void => listeners.forEach((l) => l())
  const onStorage = (e: StorageEvent): void => {
    if ((e.key === key || e.key === null) && pull()) tell()
  }
  const get = (): T => {
    if (raw === undefined) pull()
    return value
  }
  const set = (next: (now: T) => T): void => {
    const v = next(get())
    const text = JSON.stringify(v)
    if (text === raw) return
    value = v
    raw = text
    try {
      localStorage.setItem(key, text)
    } catch {
      // Storage refused the write: this window keeps the choice until it closes.
    }
    tell()
  }
  const subscribe = (l: () => void): (() => void) => {
    if (listeners.size === 0) {
      window.addEventListener('storage', onStorage)
      // A write between the first read and this listener fired its event at nobody.
      if (pull()) queueMicrotask(tell)
    }
    listeners.add(l)
    return () => {
      listeners.delete(l)
      if (listeners.size === 0) window.removeEventListener('storage', onStorage)
    }
  }
  return { get, set, use: () => useSyncExternalStore(subscribe, get) }
}

const calc = sharedValue(MOTE_CALC_KEY, parseMoteCalc)
const feed = sharedValue(MOTE_FEED_KEY, parseMoteFeed)

export const useMoteCalc = calc.use
export const setMoteCalc = calc.set
export const useMoteFeed = feed.use
export const setMoteFeed = (next: (now: MoteFeed) => MoteFeed): void => feed.set(next)

/** Fill the calculator with one item: an item window read off the screen, or an item's page. */
export const fillMoteCalc = (item: { name: string; tier: number; fraction?: number }): void => calc.set((s: MoteCalcState) => moteCalcFor(s, item))
