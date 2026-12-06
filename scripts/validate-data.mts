// validate-data.mts — dev-time checks on the wiki-derived data files, run after a re-derive and
// before a data commit: what was extracted, compared against what is known (owner, 2026-10-10).
//
//   npx tsx scripts/validate-data.mts [--client-spells <path to the game's spells_us.txt>]
//
// Sends the wiki nothing. The client file is read only when named, as a one-time dev comparison;
// nothing in the app or the scrapers depends on it. FAIL lines set a non-zero exit; note lines
// are for the reviewer.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { QUEST_ITEM_SOURCE_ORDER } from '../src/shared/quests/types'
import { hydrateQuestPack } from '../src/shared/quests/questPackCodec'
import type { QuestPackFiles } from '../src/shared/quests/questPackCodec'
import { knownClass } from './sources/questNpcPack'
import { triageWarn } from './sources/questWarnTriage'
import { NOTE_MAX } from './sources/questSpawnNotes'
import type { QuestDetail, QuestItemInfo, QuestStep, QuestStepsFrom } from '../src/shared/quests/types'
import type { SpellDbFile } from '../src/shared/types'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p: string): unknown => JSON.parse(readFileSync(join(ROOT, p), 'utf8'))
const fold = (s: string): string => s.toLowerCase().replace(/[`’]/g, "'").replace(/\s+/g, ' ').trim()
const sample = (xs: string[], n = 5): string =>
  xs.slice(0, n).join(' | ') + (xs.length > n ? ` … +${String(xs.length - n)}` : '')

let failed = false
function fail(msg: string): void {
  failed = true
  console.log(`FAIL ${msg}`)
}
const note = (msg: string): void => console.log(`note ${msg}`)

interface Item {
  summary?: string
}
interface Mob {
  name: string
  page?: string
  drops?: string[]
}
interface Quest {
  name: string
  rewards?: { name: string }[]
  requiredItems?: string[]
}

function checkItems(): Set<string> {
  const { items } = read('src/main/data/items.json') as { items: Record<string, Item> }
  const keys = Object.keys(items)
  const templated = keys.filter((k) => items[k].summary?.includes('{{'))
  if (templated.length) note(`items: ${String(templated.length)} summaries still carry a wiki template: ${sample(templated)}`)
  return new Set(keys)
}

function checkMobs(itemKeys: Set<string>): Set<string> {
  const { mobs } = read('src/renderer/src/data/eqlegends/mobs.json') as { mobs: Mob[] }
  const unknown: string[] = []
  for (const m of mobs) for (const d of m.drops ?? []) if (!itemKeys.has(d.toLowerCase())) unknown.push(`${m.name}: ${d}`)
  note(`mobs: ${String(mobs.length)}; ${String(unknown.length)} drop names with no item record: ${sample(unknown)}`)
  return new Set(mobs.map((m) => m.page ?? m.name))
}

function checkFactions(mobPages: Set<string>): void {
  const { hit } = read('src/renderer/src/data/eqlegends/mobFactions.json') as { hit: string[] }
  const orphans = hit.filter((h) => !mobPages.has(h))
  if (orphans.length) note(`mobFactions: ${String(orphans.length)} of ${String(hit.length)} name no mob record: ${sample(orphans)}`)
}

function checkQuests(): void {
  const { quests } = read('src/renderer/src/data/eqlegends/quests.json') as { quests: Quest[] }
  const placeholder = /^(unknown|none|tbd|n\/a)$/i
  const placeholders = quests.filter((q) => (q.rewards ?? []).some((r) => placeholder.test(r.name))).map((q) => q.name)
  if (placeholders.length) fail(`quests: ${String(placeholders.length)} ship a placeholder reward: ${sample(placeholders)}`)
  const both = quests
    .filter((q) => {
      const rewards = new Set((q.rewards ?? []).map((r) => fold(r.name)))
      return (q.requiredItems ?? []).some((i) => rewards.has(fold(i)))
    })
    .map((q) => q.name)
  if (both.length) note(`quests: ${String(both.length)} list an item as both turn-in and reward: ${sample(both)}`)
}

const STEP_KINDS = new Set(['talk', 'give', 'kill', 'loot', 'get', 'buy', 'craft', 'faction', 'travel', 'other'])
/** Every `QuestStepsFrom`: an owner override (D15) and a log one (D17) set the steps like an AI one. */
const STEPS_FROM = new Set<QuestStepsFrom>(['checklist', 'walkthrough', 'ai', 'owner', 'log'])
const STANDINGS = new Set(['Ally', 'Warmly', 'Kindly', 'Amiable', 'Indifferent', 'Apprehensive', 'Dubious', 'Threatening', 'Scowls'])

/** One quest's detail record: its steps' ids, kinds and gates. The problems found, as text. */
function detailProblems(d: QuestDetail): string[] {
  const steps = d.steps ?? []
  const out: string[] = []
  if (new Set(steps.map((s) => s.id)).size !== steps.length) out.push('a step id repeats')
  if (steps.some((s, i) => s.order !== i)) out.push('step order is not 0..n')
  if (steps.some((s) => !STEP_KINDS.has(s.kind))) out.push('an unknown step kind')
  if ((d.stepsFrom !== undefined) !== steps.length > 0 || (d.stepsFrom !== undefined && !STEPS_FROM.has(d.stepsFrom))) out.push('stepsFrom does not go with steps')
  const gates = [...(d.factionGates ?? []), ...steps.flatMap((s) => (s.gate ? [s.gate] : []))]
  if (gates.some((g) => !STANDINGS.has(g.standing))) out.push('an unknown standing')
  // a gate the pack named (questGateFaction.ts): it names its faction, and an NPC exactly when the NPC's faction was taken
  if (gates.some((g) => g.factionFrom !== undefined && (g.faction === undefined || (g.factionFrom === 'npc') !== (g.factionNpc !== undefined)))) out.push('a named gate without its faction or NPC')
  if (gates.some((g) => g.factionFrom === undefined && g.factionNpc !== undefined)) out.push("a gate's NPC with no factionFrom")
  out.push(...steps.flatMap((s) => stepFactProblems(s)))
  out.push(...wikiDeletedProblems(d.wikiDeleted))
  return out
}

/** The wiki's {{Delete}} reason (questInfo.ts wikiDeletedReason): a non-empty one-line string of at most 160 characters. */
function wikiDeletedProblems(del: unknown): string[] {
  if (del === undefined) return []
  return typeof del === 'string' && del.trim() !== '' && del.length <= 160 && !del.includes('\n') ? [] : ['a wikiDeleted that is not a non-empty one-line string of at most 160 characters']
}

/** A step's faction changes and danger (plan D20, questStepFacts.ts): named, signed as their direction, one per faction; a short one-line warn that is a danger, a short one-line note. */
function stepFactProblems(s: QuestStep): string[] {
  return [...stepHitProblems(s), ...stepTextProblems(s)]
}

function stepHitProblems(s: QuestStep): string[] {
  const out: string[] = []
  const hits = s.factions ?? []
  if (s.factions !== undefined && hits.length === 0) out.push('an empty factions list')
  if (hits.some((f) => f.faction.trim() === '')) out.push('a faction change names no faction')
  if (hits.some((f) => f.amount !== undefined && (f.amount === 0 || f.amount > 0 !== f.up))) out.push("a faction amount whose sign is not its direction")
  if (hits.some((f) => f.from !== undefined && (f.from !== 'mob' || s.kind !== 'kill'))) out.push("a mob's faction change on a step that is no kill")
  if (new Set(hits.map((f) => f.faction.toLowerCase())).size !== hits.length) out.push('a faction twice on one step')
  return out
}

/** A one-line text of at most `max` characters, or what is wrong with it. */
const lineProblem = (what: string, text: string | undefined, max = 120): string[] =>
  text !== undefined && (text.trim() === '' || text.length > max || text.includes('\n')) ? [`a ${what} that is empty, longer than ${String(max)} characters or more than one line`] : []

// A note holds at most two short facts (NOTE_MAX, questSpawnNotes.ts): an AI reading's own `note` and a tip the triage
// moved out of its `warn` (questWarnTriage.ts `withTriagedWarn` joins them), or a spawn tip the page states.

/** A warn is a danger of questWarnTriage.ts' closed list; warn and note are short single lines. */
function stepTextProblems(s: QuestStep): string[] {
  return [
    ...lineProblem('warn', s.warn),
    ...(s.warn !== undefined && triageWarn(s.warn).kind !== 'danger' ? ['a warn that states no danger shape (questWarnTriage.ts)'] : []),
    ...lineProblem('note', s.note, NOTE_MAX)
  ]
}

/** One item record: source kinds from the closed list, in the fixed order, a total only where rows were left out. */
function itemProblems(info: QuestItemInfo, questPages: Set<string>): string[] {
  const order = info.sources.map((s) => QUEST_ITEM_SOURCE_ORDER.indexOf(s.kind))
  const out: string[] = []
  if (order.includes(-1)) out.push('an unknown source kind')
  if (order.some((o, i) => i > 0 && o < order[i - 1])) out.push('sources out of the fixed order')
  for (const [kind, total] of Object.entries(info.counts ?? {})) {
    if (total <= info.sources.filter((s) => s.kind === kind).length) out.push(`counts.${kind} is not over its rows`)
  }
  if ((info.usedBy ?? []).some((q) => !questPages.has(q))) out.push('usedBy names no quest')
  return out
}

/** The Quests tab's three files (scripts/build-quest-pack.mts) against quests.json and each other. */
function checkQuestPack(): void {
  const dir = 'src/renderer/src/data/eqlegends'
  const { quests } = read(`${dir}/quests.json`) as { quests: QuestPackFiles['quests'] }
  // The files are slim (no step id or order, no `usedBy`): what is checked is what the tab loads.
  const { details, items, npcs } = hydrateQuestPack({
    details: read(`${dir}/questDetails.json`) as QuestPackFiles['details'],
    items: read(`${dir}/questItems.json`) as QuestPackFiles['items'],
    npcs: read(`${dir}/questNpcs.json`) as QuestPackFiles['npcs'],
    quests
  })
  const pages = new Set(quests.map((q) => q.page))
  const orphans = Object.keys(details).filter((k) => !pages.has(k))
  if (orphans.length) fail(`questDetails: ${String(orphans.length)} keys are no quest of quests.json: ${sample(orphans)}`)
  const badDetails = Object.entries(details).flatMap(([k, d]) => detailProblems(d).map((p) => `${k}: ${p}`))
  if (badDetails.length) fail(`questDetails: ${sample(badDetails)}`)
  const badItems = Object.entries(items).flatMap(([k, i]) => itemProblems(i, pages).map((p) => `${k}: ${p}`))
  if (badItems.length) fail(`questItems: ${sample(badItems)}`)
  const stepNpcs = Object.values(details).flatMap((d) => (d.steps ?? []).flatMap((s) => (s.npc === undefined ? [] : [s.npc])))
  const lost = [...new Set(stepNpcs)].filter((n) => !(n in npcs))
  if (lost.length) fail(`questNpcs: ${String(lost.length)} step NPCs have no record: ${sample(lost)}`)
  // A step is with one NPC: a header cell that lists several is never a step's `npc`.
  const listed = [...new Set(stepNpcs)].filter((n) => /,\s/.test(n))
  if (listed.length) fail(`questDetails: ${String(listed.length)} step NPCs are lists of names: ${sample(listed)}`)
  const nobody = Object.entries(details).filter(([, d]) => (d.steps ?? []).some((s) => s.kind === 'kill' && s.npc === undefined))
  if (nobody.length) fail(`questDetails: ${String(nobody.length)} quests have a kill step that names nobody: ${sample(nobody.map(([k]) => k))}`)
  const classes = Object.keys(npcs).filter((k) => npcs[k].class !== undefined && knownClass(npcs[k].class) === undefined)
  if (classes.length) fail(`questNpcs: ${String(classes.length)} NPCs have a class that is no class: ${sample(classes)}`)
  const from = (s: string): number => Object.values(details).filter((d) => d.stepsFrom === s).length
  const sourceless = Object.keys(items).filter((k) => items[k].sources.length === 0)
  const pageless = Object.keys(npcs).filter((k) => npcs[k].noPage)
  note(`quest pack: ${String(Object.keys(details).length)} details (steps from a checklist ${String(from('checklist'))}, from the walkthrough ${String(from('walkthrough'))}; wiki {{Delete}} ${String(Object.values(details).filter((d) => d.wikiDeleted !== undefined).length)}); ` +
    `${String(Object.keys(items).length)} items, ${String(sourceless.length)} with no source: ${sample(sourceless)}; ` +
    `${String(Object.keys(npcs).length)} NPCs, ${String(pageless.length)} with no mob page: ${sample(pageless)}`)
}

function checkSpells(clientFile: string | undefined): void {
  const { spells } = read('src/main/data/spells.json') as SpellDbFile
  const names = spells.map((s) => s.name)
  const broken = names.filter((n) => /[|=]/.test(n))
  if (broken.length) fail(`spells: ${String(broken.length)} names carry an unparsed field: ${sample(broken)}`)
  const seen = new Map<string, number>()
  for (const n of names) seen.set(n, (seen.get(n) ?? 0) + 1)
  const dupes = [...seen].filter(([, c]) => c > 1).map(([n, c]) => `${n} x${String(c)}`)
  if (dupes.length) note(`spells: ${String(dupes.length)} names appear on more than one page: ${sample(dupes)}`)
  if (clientFile !== undefined) auditClientNames(names, clientFile)
}

/** The page's own `|spellname`, from the committed spell cache, by the page title. */
function statedName(title: string, idByTitle: Map<string, string>): { id: string; stated: string } | undefined {
  const id = idByTitle.get(fold(title))
  if (id === undefined) return undefined
  const page = join(ROOT, 'scripts/sources/cache/spells', `${id}.wikitext`)
  if (!existsSync(page)) return undefined
  const stated = /\|\s*spellname\s*=\s*([^\n|]*)/.exec(readFileSync(page, 'utf8'))?.[1].trim() ?? ''
  return { id, stated }
}

/** One-time dev comparison against the game's own spell list. A page title the client has never
 *  heard of is a wiki typo or a duplicate page: the owner fixes it on the wiki, or names the
 *  game's spelling in spellCorrectionsList.ts with evidence. Nothing here feeds the scrape. */
function auditClientNames(names: string[], clientFile: string): void {
  if (!existsSync(clientFile)) {
    fail(`client spell file not found: ${clientFile}`)
    return
  }
  const client = new Set<string>()
  for (const line of readFileSync(clientFile, 'utf8').split('\n')) {
    const n = line.split('^')[1]
    if (n) client.add(fold(n))
  }
  const index = read('scripts/sources/cache/spells/index.json') as { titles?: Record<string, string> }
  const titles = index.titles ?? {}
  const idByTitle = new Map(Object.entries(titles).map(([id, t]) => [fold(t), id]))
  const unknown = names.filter((n) => !client.has(fold(n)))
  const typo: string[] = []
  const other: string[] = []
  for (const n of unknown) {
    const s = statedName(n, idByTitle)
    if (s !== undefined && s.stated !== '' && client.has(fold(s.stated))) typo.push(`${n} [${s.id}] (|spellname ${s.stated})`)
    else other.push(n)
  }
  console.log(`\nclient audit: ${String(unknown.length)} of ${String(names.length)} names are not in ${clientFile}`)
  console.log(`  title is not a game name but the page's |spellname is (title typo or duplicate page), ${String(typo.length)}:`)
  for (const t of typo) console.log(`    ${t}`)
  console.log(`  neither is, ${String(other.length)}: ${other.join(' | ')}`)
}

const argv = process.argv.slice(2)
const at = argv.indexOf('--client-spells')
checkFactions(checkMobs(checkItems()))
checkQuests()
checkQuestPack()
checkSpells(at === -1 ? undefined : argv[at + 1])
process.exitCode = failed ? 1 : 0
