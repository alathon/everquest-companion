import { useSyncExternalStore } from 'react'
import type { CountSource } from '@shared/types'
import { COUNT_SOURCE_KEY, COUNT_SOURCE_MIGRATED_KEY, migrateStoredCountSource, resolveCountSource } from '../inventory/countSource'

// The "Count items from" pick, one value per window. Each `useProgress` used to hold its own copy,
// read once at mount, so a change on the Sky tab never reached the always-mounted instance that
// feeds the Sky quest overlay (or the Loot tab's). One store, read by all of them.
//
// The stored pick, or the default for somebody who has never made one: both halves live in
// `countSource.ts`, which argues the export-only default (owner, 2026-12-06). An explicit stored
// choice is returned verbatim; the default reaches an absent key, and once a stored `both` (the old
// default).

let current: CountSource | null = null
const listeners = new Set<() => void>()

/** The stored pick, moved once to the export-only default (countSource.ts `migrateStoredCountSource`). */
function storedPick(): string | null {
  const stored = localStorage.getItem(COUNT_SOURCE_KEY)
  if (localStorage.getItem(COUNT_SOURCE_MIGRATED_KEY) !== null) return stored
  const moved = migrateStoredCountSource(stored, false)
  if (moved === null) localStorage.removeItem(COUNT_SOURCE_KEY)
  localStorage.setItem(COUNT_SOURCE_MIGRATED_KEY, '1')
  return moved
}

function snapshot(): CountSource {
  current ??= resolveCountSource(storedPick())
  return current
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function setCountSource(s: CountSource): void {
  localStorage.setItem(COUNT_SOURCE_KEY, s)
  current = s
  for (const l of listeners) l()
}

export function useCountSource(): CountSource {
  return useSyncExternalStore(subscribe, snapshot)
}
