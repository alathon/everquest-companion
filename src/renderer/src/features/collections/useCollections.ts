// collections/useCollections.ts — the Collections tab's three sources, joined:
//   - the book, from main (`collectionsCatalogue`: the install's Resources/Collection*.txt);
//   - where the character in play holds each item, from the Gear tab's ownership read of their
//     newest `/outputfile inventory` dump, re-asked when main picks up a rewritten dump;
//   - which chapters are done, from the achievements dump (`Collections: <chapter>`), re-asked by
//     useAchievementBook when that dump is re-read.
// The tab is keyed by character (App.tsx), so a character switch remounts it and asks again.

import { useEffect, useMemo, useState } from 'react'
import type { CollectionsPayload } from '@shared/collections/catalogue'
import { collectionLayout, EMPTY_CATALOGUE, type CollectionLayout } from '@shared/collections/catalogue'
import { heldByItemFromEntries, type HeldCopy } from '@shared/collections/held'
import { chapterAchievementName } from '@shared/collections/search'
import type { OwnershipPayload } from '@shared/planner/ownership'
import { useAchievementBook } from '../achievements/useAchievementBook'

export interface CollectionsData {
  /** the first catalogue read has settled */
  ready: boolean
  payload: CollectionsPayload
  layout: CollectionLayout
  /** itemId -> copies; empty without a dump */
  held: ReadonlyMap<number, readonly HeldCopy[]>
  /** the inventory dump's own time, or null when there is none */
  dumpedAt: number | null
  /** chapterId -> done (true/false); absent when the achievements dump does not list it */
  chapterDone: ReadonlyMap<number, boolean>
  achievementsReadAt: number | null
}

const NO_PAYLOAD: CollectionsPayload = { catalogue: EMPTY_CATALOGUE, dir: null, writtenAt: null, missing: [] }

function useCatalogue(): { ready: boolean; payload: CollectionsPayload } {
  const [state, setState] = useState<{ ready: boolean; payload: CollectionsPayload }>({ ready: false, payload: NO_PAYLOAD })
  useEffect(() => {
    let alive = true
    window.eq.collectionsCatalogue().then(
      (payload) => {
        if (alive) setState({ ready: true, payload })
      },
      () => {
        if (alive) setState({ ready: true, payload: NO_PAYLOAD })
      }
    )
    return () => {
      alive = false
    }
  }, [])
  return state
}

function useOwnership(): OwnershipPayload | null {
  const [own, setOwn] = useState<OwnershipPayload | null>(null)
  useEffect(() => {
    let alive = true
    const read = (): void => {
      window.eq.gearOwnership().then(
        (p) => {
          if (alive) setOwn(p)
        },
        () => {
          /* keep what was shown; the next dump push asks again */
        }
      )
    }
    read()
    const off = window.eq.onInventoryReload(read)
    return () => {
      alive = false
      off()
    }
  }, [])
  return own
}

export function useCollections(): CollectionsData {
  const { ready, payload } = useCatalogue()
  const own = useOwnership()
  const { book, readAt } = useAchievementBook()
  const layout = useMemo(() => collectionLayout(payload.catalogue), [payload])
  const held = useMemo(
    () => (own && own.path !== null ? heldByItemFromEntries(payload.catalogue, own.entries) : new Map<number, HeldCopy[]>()),
    [own, payload]
  )
  const chapterDone = useMemo(() => {
    const byName = new Map<string, boolean>()
    for (const g of book?.groups ?? []) for (const a of g.achievements) byName.set(a.name, a.done)
    const out = new Map<number, boolean>()
    for (const c of payload.catalogue.chapters) {
      const done = byName.get(chapterAchievementName(c.title))
      if (done !== undefined) out.set(c.id, done)
    }
    return out
  }, [book, payload])
  const dumped = own?.loadedAt ? Date.parse(own.loadedAt) : NaN
  return { ready, payload, layout, held, dumpedAt: Number.isFinite(dumped) ? dumped : null, chapterDone, achievementsReadAt: readAt }
}
