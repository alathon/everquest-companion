/**
 * The quest pack, put together: the three renderer files the Quests tab reads beyond quests.json
 * (questDetails.json, questItems.json, questNpcs.json; types in src/shared/quests/types.ts).
 * `scripts/build-quest-pack.mts` is the I/O around this; the tests call it directly.
 *
 * Deterministic: the same committed inputs give the same bytes. Keys are sorted by code unit (not
 * by locale, which differs between machines), one record per line, so a refresh's diff shows the
 * records that moved.
 */
import type { SlimQuestDetailIndex, SlimQuestStep } from '../../src/shared/quests/questPackCodec'
import { stepIdsOf } from '../../src/shared/quests/questStepId'
import type { QuestDetail, QuestDetailIndex, QuestItemIndex, QuestNpcIndex, QuestStep } from '../../src/shared/quests/types'
import { buildQuestDetail } from './questDetail'
import { buildQuestItems, findItem } from './questItemPack'
import type { ItemWhereFile } from './questItemWhere'
import { buildQuestNpcs } from './questNpcPack'
import { questWikitext } from './questPackInputs'
import type { QuestPackInputs } from './questPackInputs'
import { titleKey } from './questPage'
import { applyQuestReviews, type QuestReview } from './questReviewStore'
import { zoneEntryFor } from '../../src/shared/zones'

export interface QuestPack {
  details: QuestDetailIndex
  items: QuestItemIndex
  npcs: QuestNpcIndex
  /** quest pages of quests.json whose wikitext the cache does not hold */
  missing: string[]
}

export const PACK_FILES = {
  details: 'src/renderer/src/data/eqlegends/questDetails.json',
  items: 'src/renderer/src/data/eqlegends/questItems.json',
  npcs: 'src/renderer/src/data/eqlegends/questNpcs.json'
} as const

export const ITEM_WHERE_FILE = 'scripts/sources/cache/quest-pack/item-where.json'

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** `prereqQuests` as catalog page titles: a link through a redirect lands on its quest; a name that is no quest goes. */
function questTitles(inp: QuestPackInputs): (name: string) => string | undefined {
  const pages = new Map(inp.quests.map((q) => [titleKey(q.page), q.page]))
  return (name) => pages.get(titleKey(name)) ?? pages.get(titleKey(inp.names.redirect(name)))
}

function detailsOf(inp: QuestPackInputs, missing: string[]): QuestDetailIndex {
  const idOf = new Map(inp.members.map((m) => [m.title, m.pageid]))
  const questTitle = questTitles(inp)
  const out: QuestDetailIndex = {}
  for (const q of [...inp.quests].sort((a, b) => byCodeUnit(a.page, b.page))) {
    const pageid = idOf.get(q.page)
    const wikitext = pageid === undefined ? null : questWikitext(inp.root, pageid)
    if (pageid === undefined || wikitext === null) {
      missing.push(q.page)
      continue
    }
    const detail: QuestDetail = buildQuestDetail(q, wikitext, {
      names: inp.names,
      pageId: pageid,
      rev: inp.revs[String(pageid)],
      itemTitle: (name) => findItem(inp.items, inp.names, name)?.page,
      ingredientsOf: (name) => (findItem(inp.items, inp.names, name)?.craftedBy ?? []).flatMap((r) => r.ingredients.map((i) => i.name))
    })
    if (detail.prereqQuests) {
      const pre = [...new Set(detail.prereqQuests.map(questTitle).filter((p): p is string => p !== undefined && p !== q.page))]
      if (pre.length > 0) detail.prereqQuests = pre
      else delete detail.prereqQuests
    }
    if (Object.keys(detail).length > 0) out[q.page] = detail
  }
  return out
}

/** Build all three indexes from the committed inputs and the item-cache extract. */
/**
 * An applied override follows the shape rules the rule-read data follows: a step zone is the app's own
 * name where it has one, and a prerequisite is a quest of the catalog (a page name our data lacks stays in
 * the review file's `unresolved` list, not in the shipped data).
 */
function settleOverridden(details: QuestDetailIndex, pages: readonly string[], catalog: ReadonlySet<string>): QuestDetailIndex {
  const out = { ...details }
  for (const page of pages) {
    const d = { ...out[page] }
    if (d.steps) d.steps = d.steps.map((s) => (s.zone === undefined ? s : { ...s, zone: zoneEntryFor(s.zone)?.name ?? s.zone }))
    const prereqs = d.prereqQuests?.filter((p) => p !== page && catalog.has(p))
    if (prereqs?.length) d.prereqQuests = prereqs
    else delete d.prereqQuests
    // "may miss steps" was said of the walkthrough's rule-read steps, not of the steps that replaced them
    if (d.stepsFrom !== 'walkthrough') delete d.stepsPartial
    out[page] = d
  }
  return out
}
/** `reviews`: the stored quest reviews (questReviewStore.ts); an override read at the cached revision replaces the rule-read fields. Without them: the rules alone, which is what the review compares against. */
export function buildQuestPack(inp: QuestPackInputs, where: ItemWhereFile, reviews: readonly QuestReview[] = []): QuestPack {
  const missing: string[] = []
  const applied = applyQuestReviews(detailsOf(inp, missing), reviews, inp.revs)
  const details = settleOverridden(applied.details, applied.applied, new Set(inp.quests.map((q) => q.page)))
  const items = buildQuestItems({ quests: inp.quests, details, items: inp.items, mobs: inp.mobs, where, names: inp.names })
  const npcs = buildQuestNpcs({ quests: inp.quests, details, mobs: inp.mobs, redirects: inp.redirects })
  return { details, items, npcs, missing }
}

/** A quest's steps without `order`, and without each `id` the loader would derive (questStepId.ts). */
function slimSteps(steps: readonly QuestStep[]): SlimQuestStep[] {
  const derived = stepIdsOf(steps.map(({ id: _id, ...step }) => step))
  return steps.map(({ id, order: _order, ...step }, i) => (id === derived[i] ? step : { id, ...step }))
}

/**
 * The pack as the committed files hold it (plan D19): a step without `order` and without its `id`
 * where the loader's rule gives the same one, an item without `usedBy`. The loader derives them
 * (src/shared/quests/questPackCodec.ts `hydrateQuestPack`), so the files stay readable and say each
 * thing once. An `id` that stays in the file is one the stored text cannot give: a line cut at 260
 * characters, whose id is the hash of the whole line.
 */
export function slimQuestPack(pack: Pick<QuestPack, 'details' | 'items' | 'npcs'>): { details: SlimQuestDetailIndex; items: QuestItemIndex; npcs: QuestNpcIndex } {
  const details: SlimQuestDetailIndex = {}
  for (const [page, d] of Object.entries(pack.details)) details[page] = d.steps ? { ...d, steps: slimSteps(d.steps) } : d
  const items: QuestItemIndex = {}
  for (const [name, { usedBy: _usedBy, ...info }] of Object.entries(pack.items)) items[name] = info
  return { details, items, npcs: pack.npcs }
}

/** An index as the file holds it: one record per line, keys sorted by code unit. */
export function packJson(index: Record<string, unknown>): string {
  const keys = Object.keys(index).sort(byCodeUnit)
  const lines = keys.map((k) => `${JSON.stringify(k)}: ${JSON.stringify(index[k])}`)
  return lines.length === 0 ? '{}\n' : `{\n${lines.join(',\n')}\n}\n`
}
