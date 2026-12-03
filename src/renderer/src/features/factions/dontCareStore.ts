// factions/dontCareStore.ts — the factions a CHARACTER has marked DON'T CARE ("ignore"; factionCare.ts
// says what the mark is for), minus React. `useDontCareFactions.ts` hands it to the screens; every
// reader (the Factions tab, the Quests tab, the Quests overlay through its publisher) goes there.
//
// ONE LIST PER CHARACTER + SERVER, AND NO OTHER (owner, 2026-12-02: "ignores per character"; then,
// asked about the shared fallback list: "how do they have no character picked?", settings are per
// server, items can't move between servers, one character per server). Kept in localStorage like the
// other small per-character picks (character/exaltPrefs.ts' locks, bosses/weekClears.ts): one key,
// `eq.factionsDontCare.byCharacter`, holding `{ "<name>_<server>" (lowercased, main's characterId):
// [factionNameKey, ...] }`. Not main's progress store: the set is renderer-only (the overlay gets it
// from the main window's publisher), small, and localStorage sits in the same userData folder.
//
// NO CHARACTER: the set is EMPTY and READ-ONLY. A toggle does nothing and writes nothing; the screens
// grey their toggles and say why (`blocked`). The app has no character only before its first answer
// (a moment at startup, drawn as `loading`) and on a machine where no EverQuest log was found, where
// the no-logs screen stands in for the Factions and Quests tabs anyway (lib/noLogs.ts).
//
// THE OLD PER-MACHINE SET IS FROZEN, AND MIGRATED ONCE. `eq.factionsDontCare` (a JSON array) held the
// marks before 2026-12-02. On the first run of this build that knows its characters, it is copied to
// every character the app knows THEN — the logs in the EverQuest folder plus the attached one — that
// has no entry yet, and `eq.factionsDontCare.migrated` is stamped. After the stamp the old key is
// never read again, and it is never written at all (kept on disk, so an older build still finds it).
// A character first seen after the stamp starts with no marks: the old set was picked for the
// characters played back then, and carrying it on to every future character is the shared list the
// owner ruled out. A run that knows no character at all (and has old marks) does not stamp, so the
// migration waits for one. An entry, even an empty one, is never overwritten by the migration.

import type { CharacterRef } from '@shared/types'

/** The old per-machine set: read once for the migration, never written. */
export const MACHINE_KEY = 'eq.factionsDontCare'
export const BY_CHARACTER_KEY = 'eq.factionsDontCare.byCharacter'
/** Set once the old set has been migrated: `{ at: ISO time, to: [character ids] }`. */
export const MIGRATED_KEY = 'eq.factionsDontCare.migrated'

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

/** The marks that apply to `who`: its own entry; none for no character or one without an entry. */
export function dontCareFor(byCharacter: DontCareByCharacter, who: string): readonly string[] {
  return who !== '' && Object.prototype.hasOwnProperty.call(byCharacter, who) ? byCharacter[who] : []
}

/**
 * The one-time migration of the frozen machine set. `ids` are the characters known now. Answers
 * `stamp: false` when it must wait (old marks, but no character known to give them to); otherwise
 * the map with a copy for every known character that has no entry, and `stamp: true`.
 */
export function migrateMachineSet(
  byCharacter: DontCareByCharacter,
  machine: readonly string[],
  ids: readonly string[]
): { map: DontCareByCharacter; to: string[]; stamp: boolean } {
  const known = [...new Set(ids.filter((id) => id !== ''))]
  if (machine.length > 0 && known.length === 0) return { map: byCharacter, to: [], stamp: false }
  const map = { ...byCharacter }
  const to: string[] = []
  if (machine.length > 0) {
    for (const id of known) {
      if (Object.prototype.hasOwnProperty.call(map, id)) continue
      map[id] = [...machine]
      to.push(id)
    }
  }
  return { map, to, stamp: true }
}

/** The list with `key` flipped. */
export function toggledKeys(list: readonly string[], key: string): string[] {
  const k = key.toLowerCase()
  return list.includes(k) ? list.filter((x) => x !== k) : [...list, k]
}

/** Where the store stands: before the first answer, no character, or a character's own list. */
export type DontCareStatus = 'loading' | 'none' | 'ready'

/** The hover on a greyed toggle: why the marks cannot change now (null when they can). The words
 *  follow the app's own "No character yet. ... once your log names the character you play." */
export function dontCareBlockedText(status: DontCareStatus): string | null {
  if (status === 'loading') return 'Reading your character…'
  if (status === 'none') return 'No character yet. Ignored factions are kept per character; this unlocks once your log names the character you play.'
  return null
}

/** The two storage calls the store makes, structural so a test can fake them. */
export interface DontCareStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

/** The bridge calls the store makes (window.eq), structural so a test can fake them. */
export interface DontCareBridge {
  getCharacter: () => Promise<CharacterRef | null>
  onCharacter: (cb: (c: CharacterRef | null) => void) => () => void
  /** the characters with a log in the EverQuest folder: who the migration carries the old set to */
  listCharacters: () => Promise<CharacterRef[]>
}

export interface DontCareSnapshot {
  /** the marked factions' join keys for the current character; empty with none */
  keys: ReadonlySet<string>
  status: DontCareStatus
}

export interface DontCareStore {
  subscribe: (listener: () => void) => () => void
  /** stable identity until a toggle, a switch or the first answer */
  snapshot: () => DontCareSnapshot
  /** flip one faction's mark (`factionNameKey(name)`) for the current character; a no-op without one */
  toggle: (key: string) => void
}

const EMPTY: ReadonlySet<string> = new Set()

/**
 * The window's one store. Learns the character the useWeekClears.ts way (a `getCharacter` bootstrap
 * for the cold start, then `onCharacter`, a real push winning over the bootstrap) on the first
 * subscriber, asks the character list once for the migration, and re-reads storage on every
 * character so the newest written copy is the one shown. `loading` until both have answered.
 */
export function createDontCareStore(storage: () => DontCareStorage, bridge: () => DontCareBridge): DontCareStore {
  /** undefined until the first answer; '' = no character */
  let who: string | undefined
  /** the listed characters' ids, null until the list has answered (a failed list reads as none) */
  let listed: string[] | null = null
  let migrated = false
  const listeners = new Set<() => void>()
  let watching = false
  let sawPush = false
  let current: DontCareSnapshot = { keys: EMPTY, status: 'loading' }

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

  /** The one-time migration, if it has not run in this install; reads the frozen key, never writes it. */
  const migrate = (ids: readonly string[]): void => {
    if (migrated) return
    if (get(MIGRATED_KEY) !== null) {
      migrated = true
      return
    }
    const done = migrateMachineSet(parseByCharacter(get(BY_CHARACTER_KEY)), parseMachineSet(get(MACHINE_KEY)), ids)
    if (!done.stamp) return
    if (done.to.length > 0) put(BY_CHARACTER_KEY, done.map)
    put(MIGRATED_KEY, { at: new Date().toISOString(), to: done.to })
    migrated = true
  }

  const settle = (): void => {
    if (who === undefined || listed === null) return
    migrate(who === '' ? listed : [...listed, who])
    current =
      who === ''
        ? { keys: EMPTY, status: 'none' }
        : { keys: new Set(dontCareFor(parseByCharacter(get(BY_CHARACTER_KEY)), who)), status: 'ready' }
    for (const l of [...listeners]) l()
  }
  const become = (c: CharacterRef | null): void => {
    who = dontCareCharacterId(c)
    settle()
  }

  const watch = (): void => {
    if (watching) return
    watching = true
    const b = bridge()
    void b
      .listCharacters()
      .then(
        (cs) => cs.map((c) => dontCareCharacterId(c)),
        () => []
      )
      .then((ids) => {
        listed = ids
        settle()
      })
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
      if (current.status !== 'ready' || who === undefined || who === '') return
      const next = toggledKeys([...current.keys], key)
      // Read fresh, so another character's entry written since is kept.
      put(BY_CHARACTER_KEY, { ...parseByCharacter(get(BY_CHARACTER_KEY)), [who]: next })
      current = { keys: new Set(next), status: 'ready' }
      for (const l of [...listeners]) l()
    }
  }
}
