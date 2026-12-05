/**
 * What a name on a quest page IS: an item, an NPC, a zone, a faction or another quest. PURE (the
 * caller hands in the committed data); used by the quest pack parsers (questStepLine.ts,
 * questSteps.ts, questHandIns.ts) to tell the links of one checklist line apart.
 *
 * A name can be in two classes (`Tektite` is a mob, `Coin` an item and a word): the line's own
 * grammar decides which reading applies, this file only says which readings are possible.
 */
import { zoneEntryFor } from '../../src/shared/zones'
import { questFactionName, squashFactionName } from '../../src/shared/quests/questFactionNames'
import { titleKey } from './questPage'

export interface QuestNameSources {
  /** lowercased item page titles (`cache/quests/item-titles.json`) */
  itemTitles: Iterable<string>
  /** items.json records: the key is the lowercased name */
  items: Record<string, { page?: string; name?: string; otherNames?: string[] }>
  mobs: readonly { page: string; name: string; otherNames?: string[]; zones?: string[]; factions?: string[] }[]
  redirects: readonly { from: string; to: string }[]
  questPages: Iterable<string>
  /** spell names (spells.json): a page of that title is a spell, not an item */
  spells?: Iterable<string>
  /** pages no DB keys (wikiPages.json), with the categories their own text writes */
  otherPages?: readonly { title: string; categories: string[] }[]
}

export interface QuestNames {
  isItem(name: string): boolean
  isNpc(name: string): boolean
  isZone(name: string): boolean
  isFaction(name: string): boolean
  /** a faction of our data in any spelling every faction lookup folds (`questFactionName`, then
   *  `squashFactionName`: `TempleofSolusekRo`, `ShadowedMen`). For checks only: the parsers' `isFaction`
   *  tells a link's kind by its page, and stays exact. */
  knowsFaction(name: string): boolean
  isQuest(name: string): boolean
  /** a page of another kind: a spell, a skill, a guide, a container. Not an item, not an NPC. */
  isOther(name: string): boolean
  /** the page a redirect lands on, or the name itself */
  redirect(name: string): string
  /** the zone name `text` opens with ("East Freeport bar" -> "East Freeport"), or undefined */
  zoneAtStart(text: string): string | undefined
}

/** Longest first, so "North Freeport" is tried before "Freeport". */
const MAX_ZONE_WORDS = 5

function itemKeys(src: QuestNameSources): Set<string> {
  const out = new Set<string>()
  for (const t of src.itemTitles) out.add(titleKey(t))
  for (const [key, it] of Object.entries(src.items)) {
    out.add(titleKey(key))
    for (const n of [it.page, it.name, ...(it.otherNames ?? [])]) if (n) out.add(titleKey(n))
  }
  return out
}

function mobKeys(src: QuestNameSources): Set<string> {
  const out = new Set<string>()
  for (const m of src.mobs) for (const n of [m.page, m.name, ...(m.otherNames ?? [])]) out.add(titleKey(n))
  return out
}

function redirectMap(src: QuestNameSources): Map<string, string> {
  return new Map(src.redirects.map((r) => [titleKey(r.from), r.to]))
}

/** Zone spellings the mob pages use that the zone table does not know ("Erudin Palace"). */
function mobZoneKeys(src: QuestNameSources): Set<string> {
  const out = new Set<string>()
  for (const m of src.mobs) {
    for (const z of m.zones ?? []) if (/^[A-Z][A-Za-z' -]{2,40}$/.test(z) && !/^various$/i.test(z)) out.add(titleKey(z))
  }
  return out
}

/**
 * A link's page key: a `#fragment` names a place on the page, not another page (MediaWiki):
 * `[[Bunker Cell #1]]` is page `Bunker Cell`, which redirects to `Bunker Cell No 1`.
 */
export function pageKey(name: string): string {
  const hash = name.indexOf('#')
  return titleKey(hash > 0 ? name.slice(0, hash) : name)
}

/** A page no DB keys whose own categories file it with the items ("A Tattered Note": Book, Quest Items). */
const ITEM_CATEGORY_RE = /\bitems?$|^book$/i

/** Titles that are pages of another kind: spells, and the kept pages that are no item. */
function otherKeys(src: QuestNameSources): Set<string> {
  const out = new Set([...(src.spells ?? [])].map(titleKey))
  for (const p of src.otherPages ?? []) if (!p.categories.some((c) => ITEM_CATEGORY_RE.test(c))) out.add(titleKey(p.title))
  return out
}

export function buildQuestNames(src: QuestNameSources): QuestNames {
  const items = itemKeys(src)
  const mobs = mobKeys(src)
  const redirects = redirectMap(src)
  const mobZones = mobZoneKeys(src)
  const factions = new Set(src.mobs.flatMap((m) => m.factions ?? []).map(titleKey))
  const squashed = new Set(src.mobs.flatMap((m) => m.factions ?? []).map((f) => squashFactionName(questFactionName(f))))
  const quests = new Set([...src.questPages].map(titleKey))
  const others = otherKeys(src)
  const via = (set: Set<string>, name: string): boolean => {
    const key = pageKey(name)
    if (set.has(key)) return true
    const to = redirects.get(key)
    return to !== undefined && set.has(titleKey(to))
  }
  const isZone = (name: string): boolean => zoneEntryFor(name) !== null || mobZones.has(titleKey(name))
  const isItem = (name: string): boolean => via(items, name)
  const isNpc = (name: string): boolean => via(mobs, name)
  const isFaction = (name: string): boolean => via(factions, name)
  const isQuest = (name: string): boolean => via(quests, name)
  // A redirect to a page that is none of ours ("Blacksmithing" -> "Skill Blacksmithing") is a page of another kind.
  const isOther = (name: string): boolean => {
    const key = titleKey(name)
    if (items.has(key) || mobs.has(key) || quests.has(key)) return false
    if (others.has(key)) return true
    const to = redirects.get(key)
    return to !== undefined && !isItem(to) && !isNpc(to) && !isQuest(to) && !isZone(to) && !isFaction(to)
  }
  return {
    isItem,
    isNpc,
    isZone,
    isFaction,
    knowsFaction: (name) => isFaction(name) || squashed.has(squashFactionName(questFactionName(name))),
    isQuest,
    isOther,
    redirect: (name) => redirects.get(pageKey(name)) ?? name,
    zoneAtStart: (text) => {
      const words = text.trim().replace(/^the\s+/i, '').split(/\s+/).filter(Boolean).slice(0, MAX_ZONE_WORDS)
      for (let n = words.length; n > 0; n--) {
        const cand = words.slice(0, n).join(' ').replace(/[.,;:)]+$/, '')
        // "Neriak 3rd Gate" is not "Neriak": a number or an ordinal after the name is part of a longer one.
        if (cand && isZone(cand)) return /^(?:\d|first|second|third|fourth)/i.test(words[n] ?? '') ? undefined : cand
      }
      return undefined
    }
  }
}
