// lib/useTableSort.ts — the ONE store for a table's remembered sort (dup-ui-a-7, 2026-11-27).
//
// A table keeps its sort in localStorage under its own key from `TABLE_SORT_KEYS`
// (`@shared/tableSort`), through `useRawPref`: it survives a tab switch (only one view is mounted at
// a time), a restart, and it is live across windows. A value that does not parse, or names a column
// the table no longer has, reads as the table's default (the table's `sanitize`).

import { useCallback, useMemo, useState } from 'react'
import { useRawPref } from '../features/combat/useCombatPrefs'
import { nextColumnSort, sanitizeColumnSortOrNone, type ColumnSort, type SortDir } from '@shared/tableSort'

function parse(raw: string | null): unknown {
  if (raw === null || raw === '') return null
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

/** A remembered sort: `sanitize` turns the stored JSON into the table's sort shape. */
export function useSortPref<S>(key: string, sanitize: (raw: unknown) => S): [S, (next: S) => void] {
  const [raw, setRaw] = useRawPref(key)
  // A click whose write failed (storage denied, quota) still sorts this session; not remembered.
  const [unsaved, setUnsaved] = useState<{ sort: S } | null>(null)
  // `sanitize` must be a stable (module-level) function: the stored string is the identity.
  const stored = useMemo(() => sanitize(parse(raw)), [raw, sanitize])
  const set = useCallback(
    (next: S) => {
      try {
        setRaw(JSON.stringify(next))
        setUnsaved(null)
      } catch {
        setUnsaved({ sort: next })
      }
    },
    [setRaw]
  )
  return [unsaved === null ? stored : unsaved.sort, set]
}

/**
 * A table's columns for `useColumnSort`: a MODULE-LEVEL constant (its identity keys the read-back).
 * `initial` null: the rows start in their own order, and a third click on a column returns to it.
 */
export interface ColumnSortSpec<K extends string> {
  keys: readonly K[]
  initial: ColumnSort<K> | null
  natural: (key: K) => SortDir
}

export interface ColumnSortState<K extends string> {
  sort: ColumnSort<K> | null
  onSort: (key: K) => void
  natural: (key: K) => SortDir
}

/** The shared header rule over the shared remembered store, for a table keyed in `TABLE_SORT_KEYS`. */
export function useColumnSort<K extends string>(storeKey: string, spec: ColumnSortSpec<K>): ColumnSortState<K> {
  const sanitize = useCallback((raw: unknown) => sanitizeColumnSortOrNone(raw, spec.keys, spec.initial), [spec])
  const [sort, setSort] = useSortPref<ColumnSort<K> | null>(storeKey, sanitize)
  const onSort = useCallback((key: K) => setSort(nextColumnSort(sort, key, spec.natural, spec.initial)), [sort, setSort, spec])
  return { sort, onSort, natural: spec.natural }
}
