// inventory/useHeldItems.ts — the Inventory tab's list, live: the newest export's rows through the owned seam
// (the sheet's carry rows plus the collection book's pieces, as the Pet Den reads them; shared/owned.ts), what
// main says each is for (`items:rowFacts`, asked once per name and kept for the window), the epic list and the
// player's own marks.

import { useEffect, useMemo, useState } from 'react'
import { collectionCarryRows } from '@shared/owned'
import type { CarryRow } from '@shared/carryAll'
import type { ItemRowFacts } from '@shared/itemUse'
import { useCharacterSheet } from '../character/useCharacterSheet'
import { useGearOwnership } from '../gear/useGearOwnership'
import { useEpicOwners } from '../quests/questEpicKeepData'
import { heldItems, judge, namesToAsk, type HeldItem, type JudgedItem } from './heldItems'
import { useKeepMarks, type KeepMarks } from './keepMarks'

const NO_ROWS: readonly CarryRow[] = []

/** name -> facts, for the window's life: committed data, the same for every character. */
const FACTS = new Map<string, ItemRowFacts>()

/** Names per ask, so a first visit with a thousand names never holds main up in one piece. */
const ASK_SIZE = 250

async function askFacts(names: readonly string[]): Promise<void> {
  for (let i = 0; i < names.length; i += ASK_SIZE) {
    const got = await window.eq.itemRowFacts(names.slice(i, i + ASK_SIZE))
    for (const [name, facts] of Object.entries(got)) FACTS.set(name, facts)
  }
}

/** The facts for these items: null until every name has its answer (a failed ask stays null). */
function useFacts(items: readonly HeldItem[]): ReadonlyMap<string, ItemRowFacts> | null {
  const [answered, setAnswered] = useState<readonly HeldItem[] | null>(null)
  const missing = useMemo(() => namesToAsk(items).filter((n) => !FACTS.has(n)), [items])
  useEffect(() => {
    if (missing.length === 0) return undefined
    let alive = true
    askFacts(missing).then(
      () => {
        if (alive) setAnswered(items)
      },
      () => undefined
    )
    return () => {
      alive = false
    }
  }, [items, missing])
  return missing.length === 0 || answered === items ? FACTS : null
}

export interface HeldItemsState {
  items: readonly JudgedItem[]
  /** false until the export has been looked for */
  ready: boolean
  /** there is an export to list */
  exported: boolean
  /** false while main or the quest data has not said what the items are for */
  judged: boolean
  keep: KeepMarks
}

export function useHeldItems(): HeldItemsState {
  const { sheet, ready } = useCharacterSheet()
  const rows = sheet?.carry.rows ?? NO_ROWS
  const entries = useGearOwnership().payload.entries
  const held = useMemo(() => heldItems([...rows, ...collectionCarryRows(entries)]), [rows, entries])
  const facts = useFacts(held)
  const epics = useEpicOwners()
  const keep = useKeepMarks()
  const items = useMemo(() => held.map((it) => judge(it, facts?.get(it.item), epics, keep.marks)), [held, facts, epics, keep.marks])
  return { items, ready, exported: sheet !== null, judged: facts !== null && epics.size > 0, keep }
}
