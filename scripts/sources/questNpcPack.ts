/**
 * questNpcs.json: for every NPC a quest names, what its mob page states. PURE.
 *
 * The names: each quest's giver and related NPCs, the NPC of each step, the speaker of each say
 * line. A name finds its mob page by, in order:
 *
 *   1. the page title (case and `_` folded), or a redirect that lands on a mob page
 *      (`cache/redirects/redirects.json`; the catalog also lists them as `otherNames`);
 *   2. the in-game name (`|name`), which several pages can share (`a bandit` is four pages, one a
 *      zone each). Then the quests that use the name decide: the page whose zone is one of the
 *      quest's own zones (start zone, related zones, the step's zone). All must agree on one page.
 *
 * A name several pages share that the quests' zones do not settle keeps only what those pages
 * have in common: every zone they name, and the level, class or position when they all state the
 * same. A name no page answers is `noPage`.
 */
import type { QuestEntry } from '../../src/shared/types'
import type { MobEntry } from '../../src/shared/mobTypes'
import type { QuestDetailIndex, QuestNpcIndex, QuestNpcInfo } from '../../src/shared/quests/types'
import { zoneKey } from '../../src/shared/zones'
import { titleKey } from './questPage'

export interface NpcPackSources {
  quests: readonly QuestEntry[]
  details: QuestDetailIndex
  mobs: readonly MobEntry[]
  redirects: readonly { from: string; to: string }[]
}

/** Not a name: the header's way of saying "many" or "nobody". */
const NOT_A_NAME_RE = /^(?:various|none|n\/?a|unknown|many|multiple|\?+)$/i

interface Use {
  /** zone keys of the quest (and step) that uses the name */
  zones: Set<string>
}

function zonesOf(q: QuestEntry, extra?: string): Set<string> {
  return new Set([q.startZone, ...(q.relatedZones ?? []), extra].filter((z): z is string => z !== undefined).map((z) => zoneKey(z)))
}

/** name -> every use of it, in a stable order. */
function namedNpcs(src: NpcPackSources): Map<string, Use[]> {
  const out = new Map<string, Use[]>()
  const add = (name: string | undefined, zones: Set<string>): void => {
    if (name === undefined || NOT_A_NAME_RE.test(name.trim()) || name.trim() === '') return
    out.set(name, [...(out.get(name) ?? []), { zones }])
  }
  for (const q of src.quests) {
    add(q.giver, zonesOf(q))
    for (const n of q.relatedNpcs ?? []) add(n, zonesOf(q))
    const d = src.details[q.page]
    for (const s of d?.steps ?? []) add(s.npc, zonesOf(q, s.zone))
    for (const s of d?.sayLines ?? []) add(s.npc, zonesOf(q))
  }
  return out
}

interface MobIndex {
  byTitle: Map<string, MobEntry>
  byName: Map<string, MobEntry[]>
  /** by `looseName`: the fallback when neither the title nor the in-game name answers */
  byLoose: Map<string, MobEntry[]>
}

/**
 * A name with its leading article off and hyphens read as spaces: `Ancient Cyclops` is the in-game
 * `an ancient cyclops`, `Cazic-Thule` the in-game `Cazic Thule` (its own title redirects to a lore page).
 */
export const looseName = (name: string): string =>
  titleKey(name)
    .replace(/^(?:an?|the) /, '')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

function indexMobs(src: NpcPackSources): MobIndex {
  const byTitle = new Map<string, MobEntry>()
  const byName = new Map<string, MobEntry[]>()
  const byLoose = new Map<string, MobEntry[]>()
  for (const m of src.mobs) {
    byTitle.set(titleKey(m.page), m)
    byName.set(titleKey(m.name), [...(byName.get(titleKey(m.name)) ?? []), m])
    byLoose.set(looseName(m.name), [...(byLoose.get(looseName(m.name)) ?? []), m])
  }
  for (const m of src.mobs) for (const other of m.otherNames ?? []) if (!byTitle.has(titleKey(other))) byTitle.set(titleKey(other), m)
  for (const r of src.redirects) {
    const to = byTitle.get(titleKey(r.to))
    if (to && !byTitle.has(titleKey(r.from))) byTitle.set(titleKey(r.from), to)
  }
  return { byTitle, byName, byLoose }
}

const mobZoneKeys = (m: MobEntry): string[] => [...(m.zones ?? []), ...(m.categoryZones ?? [])].map((z) => zoneKey(z))

/** The pages a name can mean: one by title or redirect, else all that share the in-game name. */
function candidates(ix: MobIndex, name: string): MobEntry[] {
  const key = titleKey(name)
  const titled = ix.byTitle.get(key)
  const sameName = ix.byName.get(key) ?? []
  // A page titled exactly so, with no sibling of the same in-game name, is the answer.
  if (titled && sameName.every((m) => m === titled)) return [titled]
  const found = [...new Set([...(titled ? [titled] : []), ...sameName])]
  return found.length > 0 ? found : (ix.byLoose.get(looseName(name)) ?? [])
}

/** The one page the quests' zones pick out of several, or undefined. */
function pickByZone(pages: readonly MobEntry[], uses: readonly Use[]): MobEntry | undefined {
  const picks = new Set<MobEntry>()
  for (const use of uses) {
    const here = pages.filter((m) => mobZoneKeys(m).some((z) => use.zones.has(z)))
    if (here.length !== 1) return undefined
    picks.add(here[0])
  }
  return picks.size === 1 ? [...picks][0] : undefined
}

function infoOf(m: MobEntry): QuestNpcInfo {
  const info: QuestNpcInfo = {}
  const zones = [...(m.zones ?? []), ...(m.categoryZones ?? []).filter((z) => !(m.zones ?? []).includes(z))].filter((z) => !/^various$/i.test(z))
  if (zones.length > 0) info.zones = zones
  if (m.level) info.level = m.level
  const l = m.loc?.[0]
  if (l) info.loc = l.z === undefined ? { y: l.ns, x: l.ew } : { y: l.ns, x: l.ew, z: l.z }
  const cls = knownClass(m.class)
  if (cls !== undefined) info.class = cls
  if (m.factions?.length) info.factions = m.factions
  return info
}

const CLASS_WORDS = new Set(
  'warrior cleric paladin ranger shadow knight shadowknight druid monk bard rogue shaman necromancer wizard magician enchanter gm guildmaster merchant shopkeeper banker guard quest npc or'.split(' ')
)

/** A mob page's class when it is one: class names and roles only. A cell that carries a link or a note is dropped. */
export function knownClass(cls: string | undefined): string | undefined {
  const text = cls?.trim() ?? ''
  const words = text.toLowerCase().split(/[^a-z]+/).filter(Boolean)
  return words.length > 0 && /^[A-Za-z ,()]+$/.test(text) && words.every((w) => CLASS_WORDS.has(w)) ? text : undefined
}

/** What several pages of one name all state: their zones together; level and class when the same on each. */
function sharedInfo(pages: readonly MobEntry[]): QuestNpcInfo {
  const infos = pages.map(infoOf)
  const info: QuestNpcInfo = {}
  const zones = [...new Set(infos.flatMap((i) => i.zones ?? []))]
  if (zones.length > 0) info.zones = zones
  const same = <T>(values: (T | undefined)[]): T | undefined => (values.every((v) => v !== undefined && v === values[0]) ? values[0] : undefined)
  const level = same(infos.map((i) => i.level))
  if (level !== undefined) info.level = level
  const cls = same(infos.map((i) => i.class))
  if (cls !== undefined) info.class = cls
  return info
}

/** What a header cell adds after a name: `Groflah Steadirt (-211, -884)`, `Marlyn McMerin Loc: -3813, 1668`. */
const AFTER_NAME_RE = /\s*(?:\(|\bloc\b:?).*$/i

/** The names a header cell lists: `Kargek Redblade, Wenden Blackhammer`. One name gives itself. */
export function listedNames(name: string): string[] {
  return name
    .split(/\s*,\s*|\s+and\s+/)
    .map((n) => n.trim())
    .filter(Boolean)
}

/** One name's pages: as written, else with a trailing note or position taken off. */
function pagesFor(ix: MobIndex, name: string): MobEntry[] {
  const pages = candidates(ix, name)
  if (pages.length > 0) return pages
  const bare = name.replace(AFTER_NAME_RE, '').trim()
  return bare !== name && bare !== '' ? candidates(ix, bare) : []
}

export function resolveNpc(ix: MobIndex, name: string, uses: readonly Use[]): QuestNpcInfo {
  const pages = pagesFor(ix, name)
  if (pages.length === 1) return infoOf(pages[0])
  if (pages.length > 1) {
    const picked = pickByZone(pages, uses)
    return picked ? infoOf(picked) : sharedInfo(pages)
  }
  // A cell that lists several NPCs: what their pages have in common, when every one has a page.
  const parts = listedNames(name)
  const each = parts.map((p) => pagesFor(ix, p))
  if (parts.length < 2 || each.some((p) => p.length !== 1)) return { noPage: true }
  return sharedInfo(each.map((p) => p[0]))
}

/** Build the whole index, keys sorted. A cell that lists several NPCs also gets each of them under its own name. */
export function buildQuestNpcs(src: NpcPackSources): QuestNpcIndex {
  const ix = indexMobs(src)
  const named = namedNpcs(src)
  for (const [name, uses] of [...named]) {
    if (pagesFor(ix, name).length > 0) continue
    const parts = listedNames(name)
    for (const part of parts.length > 1 ? parts : []) named.set(part, [...(named.get(part) ?? []), ...uses])
  }
  const out: QuestNpcIndex = {}
  for (const name of [...named.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) {
    out[name] = resolveNpc(ix, name, named.get(name) ?? [])
  }
  return out
}

/**
 * The ONE mob page each NPC name of the quests stands for, by the same reading as `buildQuestNpcs`
 * (title or redirect, else the in-game name settled by the quests' zones). A name that several pages
 * share unsettled, or a cell listing several NPCs, has no entry: its kill states no faction hits.
 */
export function questNpcMobs(src: NpcPackSources): Map<string, MobEntry> {
  const ix = indexMobs(src)
  const out = new Map<string, MobEntry>()
  for (const [name, uses] of namedNpcs(src)) {
    const pages = pagesFor(ix, name)
    const page = pages.length === 1 ? pages[0] : pages.length > 1 ? pickByZone(pages, uses) : undefined
    if (page) out.set(name, page)
  }
  return out
}

/** The mob index, for the tests and the audit. */
export function mobIndexOf(src: NpcPackSources): MobIndex {
  return indexMobs(src)
}
