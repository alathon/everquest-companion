// quests/questData.ts — the Quests tab's data, loaded once on first use: the quest catalog
// (quests.json, the file the Factions tab reads) and the three quest pack files. Dynamic imports, so
// nothing here is parsed at app start.

import { useEffect, useMemo, useState } from 'react'
import type { QuestData, QuestEntry } from '@shared/types'
import { loadQuestPack } from '@shared/quests/questPackCodec'
import type { QuestDetailIndex, QuestItemIndex, QuestNpcIndex } from '@shared/quests/types'

export interface QuestTabData {
  quests: readonly QuestEntry[]
  byPage: ReadonlyMap<string, QuestEntry>
  details: QuestDetailIndex
  items: QuestItemIndex
  npcs: QuestNpcIndex
}

export interface QuestDataState extends QuestTabData {
  loading: boolean
  /** set when the bundled files could not be read */
  error?: string
}

const EMPTY: QuestTabData = { quests: [], byPage: new Map(), details: {}, items: {}, npcs: {} }

let loaded: QuestTabData | null = null
let pending: Promise<QuestTabData> | null = null

async function load(): Promise<QuestTabData> {
  const [catalog, details, items, npcs] = await Promise.all([
    import('../../data/eqlegends/quests.json'),
    import('../../data/eqlegends/questDetails.json'),
    import('../../data/eqlegends/questItems.json'),
    import('../../data/eqlegends/questNpcs.json')
  ])
  const quests = (catalog.default as unknown as QuestData).quests
  // The three files are slim in the repo and packed in a build: loadQuestPack takes either form
  // and fills what neither holds (step ids and order, usedBy).
  const pack = loadQuestPack({ details: details.default, items: items.default, npcs: npcs.default, quests })
  return {
    quests,
    byPage: new Map(quests.map((q) => [q.page, q])),
    details: pack.details,
    items: pack.items,
    npcs: pack.npcs
  }
}

/** The data if it has loaded, for a reader that loads it only when it needs it (the item warning). */
export const questDataNow = (): QuestTabData | null => loaded

/** Load the data (once for the session; a failed load is tried again on the next ask). */
export function loadQuestData(): Promise<QuestTabData> {
  if (loaded) return Promise.resolve(loaded)
  pending ??= load()
  return pending.then(
    (data) => {
      loaded = data
      return data
    },
    (e: unknown) => {
      pending = null
      throw e
    }
  )
}

/** The tab's data; `loading` until the first load lands, then the same object for the session. */
export function useQuestData(): QuestDataState {
  const [state, setState] = useState<QuestDataState>(() => (loaded ? { ...loaded, loading: false } : { ...EMPTY, loading: true }))
  useEffect(() => {
    if (loaded) return
    let live = true
    loadQuestData().then(
      (data) => {
        if (live) setState({ ...data, loading: false })
      },
      () => {
        if (live) setState({ ...EMPTY, loading: false, error: 'Could not read the quest data. Restart the app to try again.' })
      }
    )
    return () => {
      live = false
    }
  }, [])
  return state
}


/** What a reader of the page ids takes: the quest details, and whether they have loaded (the seam's shape). */
export interface QuestIdData {
  loading: boolean
  details: QuestDetailIndex
}

const NOT_LOADED: QuestIdData = { loading: true, details: {} }

/**
 * The quest details for a reader outside the Quests tab that needs them only from the moment `want` turns
 * true (the Factions tab's favorite stars: a row opened, or Favorites only on). Nothing is loaded before
 * that; after, the session's one copy, the same object every render. A failed load stays loading (the stars
 * wait; the Quests tab says why).
 */
export function useQuestIdDataWhen(want: boolean): QuestIdData {
  const [data, setData] = useState<QuestTabData | null>(questDataNow)
  useEffect(() => {
    if (!want || data !== null) return
    let live = true
    loadQuestData().then(
      (d) => {
        if (live) setData(d)
      },
      () => undefined
    )
    return () => {
      live = false
    }
  }, [want, data])
  return useMemo(() => (data === null ? NOT_LOADED : { loading: false, details: data.details }), [data])
}
