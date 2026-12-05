// shared/gapGiftUpdates.ts — a KNOWN item an NPC handed over whose wiki page does not name the giver
// under `|dropsfrom` (owner, 2026-12-05: "sure", to an Update row like the loot one; BRANCH_NOTES,
// Gaps tab). The engine serves each known item an NPC handed over as a `given` proof row (gaps_quests.rs
// `handed_over`): a give line names its giver (`questFacts.givenBy`), or its first mention was a
// merchant's offer or a hand-in, and gapNpcGifts.ts pairs it with a say the NPC answered. Main says what
// the item's own page names under `|dropsfrom` (gapItemMobs.ts, the loot rows' answer); a page that
// names neither the giver nor its page title gets one Drops row, "Add giver to page", on the loot row's
// path (`dropsFromUpdate`): Copy reads the page and shows the change (gapDropsFromMerge.ts,
// GiftCopyDialog.tsx); the details say "From your log, check before saving" with Remove (NpcGiftNote).
//
// An item that is also a loot row (its page names no mob at all) is one row: the loot row takes the
// giver too. A page main has no record of, or has not answered for yet, gets nothing.

import type { GapRow, GapTally } from './gaps'
import type { ItemMobs } from './gapDrops'
import { GIVEN_PROOF, rowGift, type NpcGift } from './gapNpcGifts'
import { itemBaseName } from './itemStats'

export const isGivenProof = (r: GapRow): boolean => (r.domain as string) === GIVEN_PROOF

/** The names main should be asked about: every given proof row's item, each once. */
export function givenProofNames(rows: readonly GapRow[]): string[] {
  return [...new Set(rows.filter(isGivenProof).map((r) => itemBaseName(r.name)))]
}

const keyOf = (name: string): string => itemBaseName(name).toLowerCase()
const folded = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Whether the page's dropsfrom names the giver, by its name or its catalog page title. */
function pageNamesGiver(mobs: readonly string[], npc: string, mobPage?: (name: string) => string | undefined): boolean {
  const want = new Set([folded(npc), folded(mobPage?.(npc) ?? npc)])
  return mobs.some((m) => want.has(folded(m)))
}

const one = (name: string | undefined): GapTally | undefined => (name === undefined || name === '' ? undefined : { entries: [{ name, n: 1 }], distinct: 1, all: [name] })

/** The giver's Drops row: filed under the giver's zone and the giver, its gift and the item's quest facts carried. */
function giftRow(p: GapRow, g: NpcGift): GapRow {
  const zones = one(g.zone)
  const name = itemBaseName(p.name)
  const facts = (p as { questFacts?: unknown }).questFacts
  return {
    domain: 'drop',
    name,
    kinds: p.kinds,
    count: p.count,
    first: p.first,
    last: p.last,
    details: { samples: p.details.samples, sources: one(g.npc), ...(zones === undefined ? {} : { zones }) },
    dropsFromUpdate: { page: name, giftOnly: true },
    npcGift: g,
    ...(facts === undefined ? {} : { questFacts: facts })
  } as GapRow
}

/** What the update step needs beside the rows. */
export interface GiftUpdateInputs {
  /** What each item's page names under `|dropsfrom`; absent until main has answered (gapItemMobs.ts). */
  itemMobs?: ItemMobs
  mobPage?: (name: string) => string | undefined
  /** Drops is derived (the whole tab, or the overlay's Drops copy): else the proof rows only go. */
  drops: boolean
}

/**
 * The rows without the given proof rows, each page that lacks its giver given a Drops row (or its
 * loot row the giver), and how many rows that added. The same array when there is no proof row.
 */
export function withGiftUpdates(rows: readonly GapRow[], x: GiftUpdateInputs): { rows: GapRow[]; added: number } {
  if (!rows.some(isGivenProof)) return { rows: rows as GapRow[], added: 0 }
  const kept = rows.filter((r) => !isGivenProof(r))
  if (!x.drops) return { rows: kept, added: 0 }
  const loot = new Map(kept.flatMap((r, i) => (r.domain === 'drop' && r.dropsFromUpdate !== undefined ? [[keyOf(r.name), i] as const] : [])))
  const added: GapRow[] = []
  for (const p of rows.filter(isGivenProof)) {
    const g = rowGift(p)
    const mobs = x.itemMobs?.get(keyOf(p.name))
    if (g === undefined || mobs === undefined || mobs === null || pageNamesGiver(mobs, g.npc, x.mobPage)) continue
    const at = loot.get(keyOf(p.name))
    if (at === undefined) added.push(giftRow(p, g))
    else kept[at] = { ...kept[at], npcGift: g } as GapRow
  }
  return { rows: [...kept, ...added], added: added.length }
}

/** A Drops row that adds a giver to its item page's dropsfrom: the chip's words. */
export function giftWhy(row: GapRow, g: NpcGift): string {
  const loot = row.dropsFromUpdate?.giftOnly === true ? '' : ' and the mobs you looted it from'
  return `The page for ${row.name} does not name ${g.npc} under dropsfrom. Your log shows ${g.npc} gave it to you: Copy reads the page and shows the change, with the giver${loot} added.`
}
