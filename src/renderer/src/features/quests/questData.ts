// quests/questData.ts — the Quests tab's data, loaded once on first use: the quest catalog
// (quests.json, the file the Factions tab reads) and the three quest pack files. Dynamic imports, so
// nothing here is parsed at app start.

import { useEffect, useState } from 'react'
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
    details: withE2eWikiDeleted(pack.details),
    items: pack.items,
    npcs: pack.npcs
  }
}

/** The tab's data; `loading` until the first load lands, then the same object for the session. */
export function useQuestData(): QuestDataState {
  const [state, setState] = useState<QuestDataState>(() => (loaded ? { ...loaded, loading: false } : { ...EMPTY, loading: true }))
  useEffect(() => {
    if (loaded) return
    let live = true
    pending ??= load()
    pending.then(
      (data) => {
        loaded = data
        if (live) setState({ ...data, loading: false })
      },
      () => {
        pending = null
        if (live) setState({ ...EMPTY, loading: false, error: 'Could not read the quest data. Restart the app to try again.' })
      }
    )
    return () => {
      live = false
    }
  }, [])
  return state
}

/**
 * TEMPORARY, e2e channel only (`window.eq.isE2E`): the shipped data has no `wikiDeleted` until the data
 * lane's branch lands, so tests/e2e/questsSteps.mts stubs it through `eq.e2e.questWikiDeleted` (a JSON
 * map of page to reason) before a reload. Delete at that merge, with the e2e's stub (the real pages,
 * "Become PvP (...)", carry the field then). Never read outside the e2e channel.
 */
function withE2eWikiDeleted(details: QuestDetailIndex): QuestDetailIndex {
  if (!window.eq.isE2E) return details
  let stub: unknown
  try {
    stub = JSON.parse(localStorage.getItem('eq.e2e.questWikiDeleted') ?? 'null')
  } catch {
    return details
  }
  if (stub === null || typeof stub !== 'object') return details
  const out = { ...details }
  for (const [page, reason] of Object.entries(stub as Record<string, unknown>)) if (typeof reason === 'string') out[page] = { ...out[page], wikiDeleted: reason }
  return out
}
