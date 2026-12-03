// quests/useQuestProgress.ts — the window's one held copy of the character's Quests progress, in the
// posky/progressStore.ts arrangement: `useSyncExternalStore`, one copy per window, asked on the
// first subscriber, kept current by main's push, DROPPED AT ONCE on a character switch (so one
// character's ticks are never drawn or written against another's), and a reply asked before a
// newer write is discarded. Writes go through the bridge and the reply lands in the held copy.

import { useSyncExternalStore } from 'react'
import type { CharacterRef } from '@shared/types'
import type { QuestProgressState } from '../../../../shared/quests/types'

/** The bridge calls the store makes, structural so a test can fake them. */
export interface QuestProgressBridge {
  getQuestProgress: () => Promise<QuestProgressState>
  setQuestTick: (key: string, value: boolean | null) => Promise<QuestProgressState>
  setQuestTicks: (keys: readonly string[], value: boolean | null) => Promise<QuestProgressState>
  toggleQuestPlan: (page: string) => Promise<QuestProgressState>
  addQuestToPlan: (page: string) => Promise<QuestProgressState>
  startQuestOver: (page: string) => Promise<QuestProgressState>
  removeQuestFromPlan: (page: string) => Promise<QuestProgressState>
  toggleQuestPin: (page: string) => Promise<QuestProgressState>
  rekeyQuestProgress: (mapping: Readonly<Record<string, string>>) => Promise<QuestProgressState>
  onQuestProgress: (cb: (s: QuestProgressState) => void) => () => void
  onCharacter: (cb: (c: CharacterRef | null) => void) => () => void
}

export interface QuestProgressStore {
  subscribe: (onChange: () => void) => () => void
  /** The held copy, or null before the first answer for this character. */
  current: () => QuestProgressState | null
  setTick: (key: string, value: boolean | null) => Promise<void>
  setTicks: (keys: readonly string[], value: boolean | null) => Promise<void>
  togglePlan: (page: string) => Promise<void>
  addToPlan: (page: string) => Promise<void>
  startOver: (page: string) => Promise<void>
  removeFromPlan: (page: string) => Promise<void>
  togglePin: (page: string) => Promise<void>
  /**
   * Carry title-keyed entries over to page-id keys (plan D19), AT MOST ONCE PER CHARACTER: a second
   * call before the next character switch does nothing, so a rekey that leaves entries behind (they
   * have no id) can never loop. Resolves true when it asked main.
   */
  rekeyOnce: (mapping: Readonly<Record<string, string>>) => Promise<boolean>
}

export function createQuestProgressStore(bridge: () => QuestProgressBridge): QuestProgressStore {
  let held: QuestProgressState | null = null
  const subs = new Set<() => void>()
  /** Bumped on every publish: a reply to an ask made before the latest one is older than it. */
  let writes = 0
  /** Bumped on every character switch: a write that began before one must not land after it. */
  let switches = 0
  let inFlight = false
  let again = false
  let listening = false
  /** The character epoch a rekey was last asked in (-1 = never). */
  let rekeyedIn = -1

  const publish = (next: QuestProgressState | null): void => {
    writes++
    held = next
    for (const s of subs) s()
  }

  const read = (fresh: boolean): void => {
    if (inFlight) {
      again ||= fresh
      return
    }
    inFlight = true
    const asked = writes
    void bridge()
      .getQuestProgress()
      .then((s) => {
        if (asked === writes && JSON.stringify(held) !== JSON.stringify(s)) publish(s)
      })
      .catch(() => undefined)
      .finally(() => {
        inFlight = false
        const more = again && subs.size > 0
        again = false
        if (more) read(false)
      })
  }

  // Attached once and kept: a switch while no tab reads this must still drop the old copy.
  const listen = (): void => {
    if (listening) return
    listening = true
    const b = bridge()
    b.onQuestProgress(publish)
    b.onCharacter(() => {
      switches++
      publish(null)
      if (subs.size > 0) read(true)
    })
  }

  /** Run a bridge write; its reply is the new state unless the character switched meanwhile. */
  const write = async (call: (b: QuestProgressBridge) => Promise<QuestProgressState>): Promise<void> => {
    const epoch = switches
    const reply = await call(bridge())
    // A switch since the call began: the reply may be the old character's. Drop it and re-ask.
    if (epoch === switches) publish(reply)
    else read(true)
  }

  return {
    subscribe: (onChange) => {
      listen()
      subs.add(onChange)
      read(false)
      return () => {
        subs.delete(onChange)
      }
    },
    current: () => held,
    setTick: (key, value) => write((b) => b.setQuestTick(key, value)),
    setTicks: (keys, value) => write((b) => b.setQuestTicks(keys, value)),
    togglePlan: (page) => write((b) => b.toggleQuestPlan(page)),
    addToPlan: (page) => write((b) => b.addQuestToPlan(page)),
    startOver: (page) => write((b) => b.startQuestOver(page)),
    removeFromPlan: (page) => write((b) => b.removeQuestFromPlan(page)),
    togglePin: (page) => write((b) => b.toggleQuestPin(page)),
    rekeyOnce: async (mapping) => {
      if (rekeyedIn === switches || Object.keys(mapping).length === 0) return false
      rekeyedIn = switches
      await write((b) => b.rekeyQuestProgress(mapping))
      return true
    }
  }
}

const store = createQuestProgressStore(() => window.eq)

export interface UseQuestProgress {
  /** null until the first answer for this character */
  state: QuestProgressState | null
  /** true = done by hand, false = a detected mark taken back, null = clear */
  setTick: (key: string, value: boolean | null) => Promise<void>
  /** several tick keys at once (a node serving several quest pages) */
  setTicks: (keys: readonly string[], value: boolean | null) => Promise<void>
  togglePlan: (page: string) => Promise<void>
  /** add explicitly (never a toggle that could invert while the state is unknown) */
  addToPlan: (page: string) => Promise<void>
  /** start a quest over: older hand-ins stop counting, its ticks clear */
  startOver: (page: string) => Promise<void>
  removeFromPlan: (page: string) => Promise<void>
  togglePin: (page: string) => Promise<void>
  /** carry title keys over to page-id keys, once per character */
  rekeyOnce: (mapping: Readonly<Record<string, string>>) => Promise<boolean>
}

/** The character's Quests progress and its writers, shared by every caller in the window. */
export function useQuestProgress(): UseQuestProgress {
  const state = useSyncExternalStore(store.subscribe, store.current)
  return {
    state,
    setTick: store.setTick,
    setTicks: store.setTicks,
    togglePlan: store.togglePlan,
    addToPlan: store.addToPlan,
    startOver: store.startOver,
    removeFromPlan: store.removeFromPlan,
    togglePin: store.togglePin,
    rekeyOnce: store.rekeyOnce
  }
}
