// useCurrencyReads — the currency window's screen reads as ONE module-scope store per character (the useWeekClears.ts
// shape: localStorage, the onCharacter re-key, the getCharacter bootstrap for a cold start). The pure half is
// currencyReads.ts. `recordCurrencyRead` is callable from outside a render, so the screen-read path can write it.

import { useSyncExternalStore } from 'react'
import { currencyReadCounts, type CurrencyShotReply } from '@shared/currencyWindow'
import { itemCountKey } from '../../lib/itemName'
import { currencyReadsStorageKey, joinCurrencyReads, mergeCurrencyRead, parseCurrencyReads, type CurrencyReads } from './currencyReads'
import { primaryName, type AliasAware } from '../../../../shared/characterAliases'

interface Snapshot {
  reads: CurrencyReads
  character: string | null
}

let snapshot: Snapshot = { reads: {}, character: null }
const listeners = new Set<() => void>()
let watching = false
/** the character has been heard (the getCharacter bootstrap or a push); until then a read waits in `early` */
let known = false
/** reads recorded before the character was known: moved into its bucket once it is (review of 0.1.66: a capture on a
 *  cold start went to the no-character bucket and the bootstrap's answer then replaced the screen with the stored one) */
let early: CurrencyReads = {}

function read(character: string | null): CurrencyReads {
  try {
    return parseCurrencyReads(localStorage.getItem(currencyReadsStorageKey(character)))
  } catch {
    return {}
  }
}

function emit(next: Snapshot): void {
  snapshot = next
  for (const l of [...listeners]) l()
}

function persist(character: string | null, reads: CurrencyReads): void {
  try {
    localStorage.setItem(currencyReadsStorageKey(character), JSON.stringify(reads))
  } catch {
    /* a storage that won't take the write still updates the screen for this session */
  }
}

// An alias's reads are its character's: the primary's key (shared/characterAliases.ts).
const keyOf = (c: AliasAware | null): string | null => (c ? `${primaryName(c)}_${c.server}` : null)

function watch(): void {
  if (watching) return
  watching = true
  void window.eq.getCharacter().then(
    (c) => {
      // a push that came first is newer than this answer
      if (!known) settle(keyOf(c))
    },
    () => {
      if (!known) settle(null)
    }
  )
  window.eq.onCharacter((c) => settle(keyOf(c)))
}

/** The character is known: its stored reads, with any read taken before then moved over them and written down. */
function settle(character: string | null): void {
  known = true
  let reads = read(character)
  if (Object.keys(early).length > 0) {
    reads = joinCurrencyReads(reads, early)
    early = {}
    persist(character, reads)
  }
  emit({ character, reads })
}

function subscribe(listener: () => void): () => void {
  watch()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getSnapshot = (): Snapshot => snapshot

/** Store one read of the currency window (item key → count), only the rows it saw. */
export function recordCurrencyRead(seen: Readonly<Record<string, number>>, at: number): void {
  watch()
  const next = mergeCurrencyRead(snapshot.reads, seen, at)
  if (known) persist(snapshot.character, next)
  else early = mergeCurrencyRead(early, seen, at)
  emit({ ...snapshot, reads: next })
}

/** A screen read of the currency window (a paste, or a capture's): its named rows stored; how many were. */
export function recordCurrencyShot(read: CurrencyShotReply, at: number): number {
  const counts = currencyReadCounts(read.rows, itemCountKey)
  const n = Object.keys(counts).length
  if (n > 0) recordCurrencyRead(counts, at)
  return n
}

/** Whose reads they are (`<name>_<server>`); null until the character is known. */
export function useCurrencyReadsOwner(): string | null {
  return useSyncExternalStore(subscribe, getSnapshot).character
}

/** The current character's reads. */
export function useCurrencyReads(): CurrencyReads {
  return useSyncExternalStore(subscribe, getSnapshot).reads
}
