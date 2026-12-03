// factions/dontCareStore.ts — the factions a CHARACTER has marked DON'T CARE ("ignore"; factionCare.ts
// says what the mark is for), minus React. `useDontCareFactions.ts` hands it to the screens; every
// reader (the Factions tab, the Quests tab, the Quests overlay through its publisher) goes there.
//
// PER CHARACTER + SERVER (owner, 2026-12-02, asked "per machine, or per character?": "ignores per
// character"). Kept in localStorage like the other small per-character picks (character/
// exaltPrefs.ts' locks, bosses/weekClears.ts): one key, `eq.factionsDontCare.byCharacter`, holding
// `{ "<name>_<server>" (lowercased, main's characterId): [factionNameKey, ...] }`. Not main's progress
// store: the set is renderer-only (the overlay gets it from the main window's publisher), small, and
// localStorage sits in the same userData folder, so it survives a reinstall exactly as before.
//
// NOBODY LOSES MARKS. The per-machine set of the app before this change (`eq.factionsDontCare`, a JSON
// array) is carried over ONCE to each character, the first time that character is seen: its entry is
// created as a copy of the machine set. THE ENTRY IS THE GUARD: a character with an entry (even an
// empty one) is never carried over again, so a mark removed later does not come back. The machine
// key is never deleted, so an older build still finds it.
//
// NO CHARACTER YET (before a log is picked): the set read is the machine set, and a toggle writes the
// machine set, as the app always did. Those marks reach every character not yet seen.

import type { CharacterRef } from '@shared/types'

export const MACHINE_KEY = 'eq.factionsDontCare'
export const BY_CHARACTER_KEY = 'eq.factionsDontCare.byCharacter'

/** Every character's marks as stored, by `dontCareCharacterId`. */
export type DontCareByCharacter = Record<string, string[]>

/** The character's id in the store: main's `characterId` (`<name>_<server>`, lowercased); '' = none. */
export function dontCareCharacterId(c: Pick<CharacterRef, 'name' | 'server'> | null | undefined): string {
  return c ? `${c.name}_${c.server}`.toLowerCase() : ''
}

const keysOf = (raw: unknown): string[] => (Array.isArray(raw) ? [...new Set(raw.map((s) => String(s).toLowerCase()))] : [])

/** The machine set as stored (a JSON array); anything else reads as empty. */
export function parseMachineSet(raw: string | null): string[] {
  try {
    return keysOf(JSON.parse(raw ?? '[]'))
  } catch {
    return []
  }
}

/** The per-character map as stored; a malformed value reads as empty, a malformed entry is dropped. */
export function parseByCharacter(raw: string | null): DontCareByCharacter {
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}')
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: DontCareByCharacter = {}
    for (const [who, list] of Object.entries(parsed)) if (Array.isArray(list)) out[who] = keysOf(list)
    return out
  } catch {
    return {}
  }
}

/** The marks that apply to `who`: its own entry, else (no character, or not seen yet) the machine set. */
export function dontCareFor(byCharacter: DontCareByCharacter, machine: readonly string[], who: string): readonly string[] {
  return who !== '' && Object.prototype.hasOwnProperty.call(byCharacter, who) ? byCharacter[who] : machine
}

/** The map with `who`'s first-sight copy of the machine set, or null when there is nothing to carry. */
export function withCarryOver(byCharacter: DontCareByCharacter, machine: readonly string[], who: string): DontCareByCharacter | null {
  if (who === '' || Object.prototype.hasOwnProperty.call(byCharacter, who)) return null
  return { ...byCharacter, [who]: [...machine] }
}

/** The list with `key` flipped. */
export function toggledKeys(list: readonly string[], key: string): string[] {
  const k = key.toLowerCase()
  return list.includes(k) ? list.filter((x) => x !== k) : [...list, k]
}

/** The two storage calls the store makes, structural so a test can fake them. */
export interface DontCareStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

/** The two bridge calls the store makes (window.eq), structural so a test can fake them. */
export interface DontCareBridge {
  getCharacter: () => Promise<CharacterRef | null>
  onCharacter: (cb: (c: CharacterRef | null) => void) => () => void
}

export interface DontCareStore {
  subscribe: (listener: () => void) => () => void
  /** the marked factions' join keys for the current character; stable identity until it changes */
  snapshot: () => ReadonlySet<string>
  /** flip one faction's mark (`factionNameKey(name)`) for the current character, or the machine set */
  toggle: (key: string) => void
}

/**
 * The window's one store. Learns the character the useWeekClears.ts way (a `getCharacter` bootstrap
 * for the cold start, then `onCharacter`, a real push winning over the bootstrap) on the first
 * subscriber, and re-reads storage on every character so the newest written copy is the one shown.
 */
export function createDontCareStore(storage: () => DontCareStorage, bridge: () => DontCareBridge): DontCareStore {
  let who = ''
  const listeners = new Set<() => void>()
  let watching = false
  let sawPush = false

  const get = (key: string): string | null => {
    try {
      return storage().getItem(key)
    } catch {
      return null
    }
  }
  const put = (key: string, value: unknown): void => {
    try {
      storage().setItem(key, JSON.stringify(value))
    } catch {
      // A full or blocked store keeps the marks for this run only.
    }
  }

  /** The marks for `id`, carrying the machine set over (and saving that) on a first sight. */
  const read = (id: string): ReadonlySet<string> => {
    const machine = parseMachineSet(get(MACHINE_KEY))
    const all = parseByCharacter(get(BY_CHARACTER_KEY))
    const carried = withCarryOver(all, machine, id)
    if (carried !== null) put(BY_CHARACTER_KEY, carried)
    return new Set(dontCareFor(carried ?? all, machine, id))
  }

  let current = read('')

  const emit = (): void => {
    for (const l of [...listeners]) l()
  }
  const become = (c: CharacterRef | null): void => {
    who = dontCareCharacterId(c)
    current = read(who)
    emit()
  }

  const watch = (): void => {
    if (watching) return
    watching = true
    const b = bridge()
    void b
      .getCharacter()
      .then((c) => {
        if (!sawPush) become(c)
      })
      .catch(() => undefined)
    b.onCharacter((c) => {
      sawPush = true
      become(c)
    })
  }

  return {
    subscribe(listener) {
      watch()
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    snapshot: () => current,
    toggle(key) {
      const next = toggledKeys([...current], key)
      if (who === '') put(MACHINE_KEY, next)
      // Read fresh, so another character's entry written since is kept.
      else put(BY_CHARACTER_KEY, { ...parseByCharacter(get(BY_CHARACTER_KEY)), [who]: next })
      current = new Set(next)
      emit()
    }
  }
}
