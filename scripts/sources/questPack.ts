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
import { buildQuestNpcs, questNpcMobs } from './questNpcPack'
import { questWikitext } from './questPackInputs'
import type { QuestPackInputs } from './questPackInputs'
import { titleKey } from './questPage'
import { applyQuestReviews, type QuestReview } from './questReviewStore'
import { receiptBlocks, withMobFactions, withPageFacts } from './questStepFacts'
import type { PageFacts } from './questStepFacts'
import { ZONES, zoneEntryFromCatalog } from '../../src/shared/zones'
import type { MobEntry } from '../../src/shared/mobTypes'
import { factionNameKey } from '../../src/shared/outputs/factions'
import type { QuestFactionGate, QuestStepFaction } from '../../src/shared/quests/types'
import { nameCore } from './questReviewText'
import { factionNameIndex, zoneNameIndex } from './questResolve'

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

/** What the step-fact rules (questStepFacts.ts) need of each page, kept so they run again on overridden steps. */
type FactsOf = Map<string, PageFacts>

function detailsOf(inp: QuestPackInputs, missing: string[], facts: FactsOf): QuestDetailIndex {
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
      // a name with a #fragment keeps the page's own spelling in the steps; its item record carries `page` (questItemPack.ts)
      itemTitle: (name) => (name.includes('#') ? undefined : findItem(inp.items, inp.names, name)?.page),
      ingredientsOf: (name) => (findItem(inp.items, inp.names, name)?.craftedBy ?? []).flatMap((r) => r.ingredients.map((i) => i.name))
    })
    if (detail.prereqQuests) {
      const pre = [...new Set(detail.prereqQuests.map(questTitle).filter((p): p is string => p !== undefined && p !== q.page))]
      if (pre.length > 0) detail.prereqQuests = pre
      else delete detail.prereqQuests
    }
    const pageFacts: PageFacts = { catalog: q, blocks: receiptBlocks(wikitext, inp.names), key: (name) => nameCore(inp.names.redirect(name)) }
    facts.set(q.page, pageFacts)
    if (detail.steps) detail.steps = withPageFacts(detail.steps, pageFacts)
    if (Object.keys(detail).length > 0) out[q.page] = detail
  }
  return out
}

/** Build all three indexes from the committed inputs and the item-cache extract. */
/**
 * An applied override follows the shape rules the rule-read data follows: a prerequisite is a quest of
 * the catalog (a page name our data lacks stays in the review file's `unresolved` list, not in the
 * shipped data). Zones and factions: `withResolvedNames`, on every page.
 */
function settleOverridden(details: QuestDetailIndex, pages: readonly string[], catalog: ReadonlySet<string>, facts: FactsOf): QuestDetailIndex {
  const out = { ...details }
  for (const page of pages) {
    const d = { ...out[page] }
    // the page's own faction changes and dangers, on the steps that replaced the rule-read ones
    const pageFacts = facts.get(page)
    if (d.steps && pageFacts) d.steps = withPageFacts(d.steps, pageFacts)
    const prereqs = d.prereqQuests?.filter((p) => p !== page && catalog.has(p))
    if (prereqs?.length) d.prereqQuests = prereqs
    else delete d.prereqQuests
    // "may miss steps" was said of the walkthrough's rule-read steps, not of the steps that replaced them
    if (d.stepsFrom !== 'walkthrough') delete d.stepsPartial
    // an item the override hands in is no longer one the page only mentions
    const handed = new Set((d.handIns ?? []).map((h) => h.item.toLowerCase()))
    const mentioned = d.mentioned?.filter((m) => !handed.has(m.toLowerCase()))
    if (mentioned?.length) d.mentioned = mentioned
    else delete d.mentioned
    out[page] = d
  }
  return out
}
/**
 * Rule a of questStepFacts.ts on the FINAL steps, after any override: a kill is a kill whoever read
 * the page, so an override's kill step takes its mob's hits the same as a rule-read one. The mob is
 * the one page questNpcs.json's reading gives the name.
 */
function withKillFactions(details: QuestDetailIndex, mobs: ReadonlyMap<string, MobEntry>): QuestDetailIndex {
  const out: QuestDetailIndex = {}
  for (const [page, d] of Object.entries(details)) out[page] = d.steps ? { ...d, steps: withMobFactions(d.steps, (npc) => mobs.get(npc)) } : d
  return out
}

/** A zone or faction name as the app's tables spell it, or the name as written when they do not know it. */
interface NameFold {
  zone: (name: string) => string
  faction: (name: string) => string
}

/**
 * questResolve.ts's zone and faction tables. A zone is the zone table's own name (the app folds
 * `zoneEntryFromCatalog` first, then the redirect cache and spacing: `Mistmoore` is
 * `Castle Mistmoore`). A faction is the spelling the mob pages use most (`TempleofSolusekRo` is
 * `Temple of Solusek Ro`), so a step's hit meets the player's standing under `factionNameKey`.
 */
export function nameFold(inp: Pick<QuestPackInputs, 'mobs' | 'names'>): NameFold {
  const redirect = (name: string): string => inp.names.redirect(name)
  const zones = zoneNameIndex(ZONES, redirect)
  const factions = factionNameIndex(inp.mobs, redirect)
  return {
    zone: (name) => zoneEntryFromCatalog(name)?.name ?? zones.resolve(name)?.value ?? name,
    faction: (name) => {
      const to = factions.resolve(name)?.value
      return to === undefined || factionNameKey(to) === factionNameKey(name) ? name : to
    }
  }
}

function foldGate(g: QuestFactionGate | undefined, fold: NameFold): QuestFactionGate | undefined {
  return g?.faction === undefined ? g : { ...g, faction: fold.faction(g.faction) }
}

/**
 * Two hits that fold onto one spelling (`CircleofUnseenHands` stated by the page, `Circle of Unseen
 * Hands` from the killed mob) are one: the page's own entry first, an amount from whichever states
 * one. Two of the other direction both stay: the page and the mob disagree, and the screen shows both.
 */
function mergeHit(a: QuestStepFaction, b: QuestStepFaction): QuestStepFaction | undefined {
  if (a.up !== b.up) return undefined
  return a.amount === undefined && b.amount !== undefined ? { ...a, amount: b.amount } : a
}

/** One step's zone and factions through `fold`. */
function foldStep(s: QuestStep, fold: NameFold): QuestStep {
  const out = { ...s }
  if (s.zone !== undefined) out.zone = fold.zone(s.zone)
  if (s.gate) out.gate = foldGate(s.gate, fold)
  if (s.factions) {
    const kept: QuestStepFaction[] = []
    for (const f of s.factions) {
      const hit = { ...f, faction: fold.faction(f.faction) }
      const at = kept.findIndex((k) => k.faction.toLowerCase() === hit.faction.toLowerCase())
      const merged = at < 0 ? undefined : mergeHit(kept[at], hit)
      if (merged) kept[at] = merged
      else kept.push(hit)
    }
    out.factions = kept
  }
  return out
}

/** Every page's step zones and factions, and its quest-wide gates, as the app's tables spell them (questResolve.ts). */
function withResolvedNames(details: QuestDetailIndex, fold: NameFold): QuestDetailIndex {
  const out: QuestDetailIndex = {}
  for (const [page, d] of Object.entries(details)) {
    const next = { ...d }
    if (d.steps) next.steps = d.steps.map((s) => foldStep(s, fold))
    if (d.factionGates) next.factionGates = d.factionGates.map((g) => foldGate(g, fold) ?? g)
    out[page] = next
  }
  return out
}

/** `reviews`: the stored quest reviews (questReviewStore.ts); an override read at the cached revision replaces the rule-read fields. Without them: the rules alone, which is what the review compares against. */
export function buildQuestPack(inp: QuestPackInputs, where: ItemWhereFile, reviews: readonly QuestReview[] = []): QuestPack {
  const missing: string[] = []
  const facts: FactsOf = new Map()
  const fold = nameFold(inp)
  // Folded before the overrides are applied, so the rules an override is checked against (`rulesHash`)
  // are the rules `prepare` and `status` see: the same names on both sides.
  const applied = applyQuestReviews(withResolvedNames(detailsOf(inp, missing, facts), fold), reviews, inp.revs)
  const settled = withResolvedNames(settleOverridden(applied.details, applied.applied, new Set(inp.quests.map((q) => q.page)), facts), fold)
  const npcSrc = { quests: inp.quests, details: settled, mobs: inp.mobs, redirects: inp.redirects }
  // again after the kills: a mob page's own faction spelling folds the same way
  const details = withResolvedNames(withKillFactions(settled, questNpcMobs(npcSrc)), fold)
  const items = buildQuestItems({ quests: inp.quests, details, items: inp.items, mobs: inp.mobs, where, names: inp.names })
  const npcs = buildQuestNpcs(npcSrc)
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
