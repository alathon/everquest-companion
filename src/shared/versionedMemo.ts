// versionedMemo.ts — ONE VALUE, BUILT ONCE PER VERSION OF ITS INPUTS (2026-11-29, Kunark readiness plan
// item 7). The shape every era cache takes: main's gear index layer 3 keyed on `eraVersion()`, the
// renderer's Gear / Exaltations / Tradeskills fetches keyed on `scopeGeneration()`. Asked at the
// version it was built at, it hands back the same value; asked after the version moved (a box in
// Preferences > Expansions, the clock crossing a release date), it builds again. Pure: the node test
// runner loads it.

export interface VersionedMemo<T> {
  /** The value built at the current version, built now when there is none or the version moved. */
  get(build: () => T): T
  /** The value when it was built at the current version, else undefined. Never builds. */
  peek(): T | undefined
  /** Forget the value if it is still this one (a rejected promise), so the next `get` builds. */
  forget(value: T): void
}

/**
 * The version is read BEFORE the build: a build that runs over several turns (a sliced walk, a
 * fetch) while the version moves keeps the older stamp, so the next `get` builds again rather than
 * keeping an answer from before the move.
 */
export function versionedMemo<T>(version: () => number): VersionedMemo<T> {
  let slot: { at: number; value: T } | null = null
  return {
    get(build) {
      const at = version()
      if (slot !== null && slot.at === at) return slot.value
      const value = build()
      slot = { at, value }
      return value
    },
    peek() {
      return slot !== null && slot.at === version() ? slot.value : undefined
    },
    forget(value) {
      if (slot !== null && slot.value === value) slot = null
    }
  }
}
