// shared/quests/questPackCodec.ts — the three forms of the Quests tab's data, and the way between them
// (plan D19: readable in the repo, packed in the build). PURE, no dependency.
//
//   COMMITTED  src/renderer/src/data/eqlegends/{questDetails,questItems,questNpcs}.json. Name-based,
//              one record a line, written by scripts/build-quest-pack.mts. SLIM: a step has no
//              `order` and no `id` (but for the few the rule in questStepId.ts would not give), an
//              item no `usedBy`. All three follow from what the files do hold.
//   FULL       the contract (types.ts): what every consumer reads. `hydrateQuestPack` makes it.
//   PACKED     what the renderer bundle ships (scripts/vite/questPackPlugin.ts swaps it in at build
//              time): name tables and tuples, `{ v: 1, k: ... }` (questPackDetails.ts,
//              questPackItems.ts). Plain JSON, no compression: the installer compresses.
//
// READ THE FILES THROUGH `loadQuestPack` (or `hydrateQuestPack` when the input is known to be the
// committed form). It takes either form of each file, so the same code runs in a production build
// (packed), under the dev server (packed or plain) and in a node script or a test (plain).
//
// The round trip is a test over the real files (tests/questPackCodec.test.mts):
// `unpackQuestData(packQuestData(x))` deep-equals `hydrateQuestPack(x)`.

import type { QuestEntry } from '../types'
import { packDetails, unpackDetails } from './questPackDetails'
import type { PackedDetails, SlimQuestDetail, SlimQuestDetailIndex, SlimQuestStep } from './questPackDetails'
import { packItems, packNpcs, unpackItems, unpackNpcs } from './questPackItems'
import type { PackedItems, PackedNpcs } from './questPackItems'
import { stepIdsOf } from './questStepId'
import type { QuestDetail, QuestDetailIndex, QuestItemIndex, QuestNpcIndex } from './types'

export { packDetails, packItems, packNpcs, unpackDetails, unpackItems, unpackNpcs }
export type { PackedDetails, PackedItems, PackedNpcs, SlimQuestDetail, SlimQuestDetailIndex, SlimQuestStep }

/** The catalog fields the pack is derived with. */
export type QuestPackQuest = Pick<QuestEntry, 'page' | 'requiredItems'>

/** The three files as committed (or already full: the extra fields are recomputed). */
export interface QuestPackFiles {
  details: SlimQuestDetailIndex
  items: QuestItemIndex
  npcs: QuestNpcIndex
  quests: readonly QuestPackQuest[]
}

/** The contract's three indexes. */
export interface QuestPackIndexes {
  details: QuestDetailIndex
  items: QuestItemIndex
  npcs: QuestNpcIndex
}

export interface PackedQuestData {
  details: PackedDetails
  items: PackedItems
  npcs: PackedNpcs
  quests: readonly QuestPackQuest[]
}

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** A detail with each step's `order` (its position) and `id` (its own, else questStepId.ts's) filled in. */
function fullDetail(d: SlimQuestDetail): QuestDetail {
  if (!d.steps) return d as QuestDetail
  const ids = stepIdsOf(d.steps)
  return { ...d, steps: d.steps.map((s, order) => ({ ...s, id: ids[order], order })) }
}

/**
 * The quest pages that need each item: a quest's required items, what its steps hand over or tell
 * the player to obtain, and its hand-ins. Pages sorted by code unit. Not what a step yields, a
 * reward, or a combine's container: nobody is sent to find those for that quest.
 */
export function usedByOf(quests: readonly QuestPackQuest[], details: SlimQuestDetailIndex): Map<string, string[]> {
  const users = new Map<string, Set<string>>()
  const note = (item: string, page: string): void => {
    const set = users.get(item) ?? new Set<string>()
    set.add(page)
    users.set(item, set)
  }
  for (const q of quests) {
    const d: SlimQuestDetail = details[q.page] ?? {}
    for (const item of q.requiredItems ?? []) note(item, q.page)
    for (const h of d.handIns ?? []) note(h.item, q.page)
    for (const s of d.steps ?? []) for (const need of [...(s.gives ?? []), ...(s.needs ?? [])]) note(need.item, q.page)
  }
  return new Map([...users].map(([item, pages]) => [item, [...pages].sort(byCodeUnit)]))
}

function fullItems(items: QuestItemIndex, users: ReadonlyMap<string, string[]>): QuestItemIndex {
  const out: QuestItemIndex = {}
  for (const [name, info] of Object.entries(items)) {
    const { usedBy: _stored, ...rest } = info
    const usedBy = users.get(name)
    out[name] = usedBy ? { ...rest, usedBy } : rest
  }
  return out
}

/** The committed files as the contract's indexes: step `id` and `order` filled, `usedBy` derived. Idempotent. */
export function hydrateQuestPack(files: QuestPackFiles): QuestPackIndexes {
  const details: QuestDetailIndex = {}
  for (const [page, d] of Object.entries(files.details)) details[page] = fullDetail(d)
  return { details, items: fullItems(files.items, usedByOf(files.quests, files.details)), npcs: files.npcs }
}

/** The shipped form of the three files; the catalog rides along for `unpackQuestData`. */
export function packQuestData(files: QuestPackFiles): PackedQuestData {
  return { details: packDetails(files.details), items: packItems(files.items), npcs: packNpcs(files.npcs), quests: files.quests }
}

/** The shipped form back as the contract's indexes. */
export function unpackQuestData(packed: PackedQuestData): QuestPackIndexes {
  return hydrateQuestPack({ details: unpackDetails(packed.details), items: unpackItems(packed.items), npcs: unpackNpcs(packed.npcs), quests: packed.quests })
}

/** Is this a packed file of the given kind? A plain file is a record of objects, so its `v` is never a number. */
function isPacked<K extends string>(raw: unknown, kind: K): raw is { v: 1; k: K } {
  if (typeof raw !== 'object' || raw === null) return false
  const file = raw as { v?: unknown; k?: unknown }
  if (file.k !== kind || typeof file.v !== 'number') return false
  if (file.v !== 1) throw new Error(`quest pack: ${kind} is packed as version ${String(file.v)}, which this build does not read`)
  return true
}

/**
 * The three files as imported, packed or plain, as the contract's indexes. The one way in for the
 * tab: `loadQuestPack({ details: d.default, items: i.default, npcs: n.default, quests })`.
 */
export function loadQuestPack(raw: { details: unknown; items: unknown; npcs: unknown; quests: readonly QuestPackQuest[] }): QuestPackIndexes {
  return hydrateQuestPack({
    details: isPacked(raw.details, 'details') ? unpackDetails(raw.details as PackedDetails) : (raw.details as SlimQuestDetailIndex),
    items: isPacked(raw.items, 'items') ? unpackItems(raw.items as PackedItems) : (raw.items as QuestItemIndex),
    npcs: isPacked(raw.npcs, 'npcs') ? unpackNpcs(raw.npcs as PackedNpcs) : (raw.npcs as QuestNpcIndex),
    quests: raw.quests
  })
}
