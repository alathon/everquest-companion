/**
 * D14: the AI interprets the page, it adds nothing. Every item, NPC, zone, faction and quest a
 * reading names must (1) occur in the page's own wikitext (or the log witness's lines, D17) and
 * (2) resolve in our data where our data has that kind; every count above 1 must be a number the
 * page states near the item. One failed name rejects the whole reading: nothing is dropped
 * silently. Also the evidence filter for a log override: only NPC dialogue, the player's own
 * says, trade, loot, task and faction lines may be quoted, never another player's chat. PURE.
 */
import type { QuestEntry } from '../../src/shared/types'
import type { QuestDetail } from '../../src/shared/quests/types'
import { zoneEntryFor } from '../../src/shared/zones'
import type { QuestNames } from './questNames'
import { titleKey } from './questPage'
import type { ReadingFields, Witness } from './questReviewSchema'

export interface Validation {
  ok: boolean
  unmatched: string[]
}

export type NameKind = 'item' | 'npc' | 'zone' | 'faction' | 'quest'

/** Does a name of this kind resolve in our data? */
export type Resolves = Record<NameKind, (name: string) => boolean>

export interface ValidateContext {
  wikitext: string
  /** the witness's lines and names count as "on the page" (D17) */
  witness?: Witness
  resolves: Resolves
}

// ---- the page as one searchable string --------------------------------------------------------

/** Lower case, quotes dropped, every other mark a space; padded so a word search needs no regex. */
export function normText(s: string): string {
  const t = s
    .toLowerCase()
    .replace(/&#0?39;|&apos;|&#96;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[`'’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  return ` ${t} `
}

/** `[[Target|Label]]` read as both, brackets dropped so `[[Gland]]s` reads `Glands`. */
export function pageHaystack(wikitext: string, extra: readonly string[] = []): string {
  const expanded = wikitext.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$1 | $2').replace(/\[\[|\]\]/g, '')
  return normText([expanded, ...extra].join('\n'))
}

/** A name's search key: normalized, without the wiki's leading article. */
export function nameCore(name: string): string {
  return normText(name).trim().replace(/^(?:a|an|the) /, '')
}

/** Where the name occurs (start offsets), allowing a plural `s` / `es`. */
function occurrences(hay: string, name: string): number[] {
  const core = nameCore(name)
  if (core === '') return []
  const out: number[] = []
  for (let i = hay.indexOf(` ${core}`); i >= 0; i = hay.indexOf(` ${core}`, i + 1)) {
    const rest = hay.slice(i + 1 + core.length)
    if (rest.startsWith(' ') || rest.startsWith('s ') || rest.startsWith('es ')) out.push(i)
  }
  return out
}

export const onPage = (hay: string, name: string): boolean => occurrences(hay, name).length > 0

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty']
const COUNT_WINDOW = 120

/** Is `count` written (digits or a word) within a short stretch of an occurrence of `item`? */
export function countNear(hay: string, item: string, count: number): boolean {
  const digits = new RegExp(`(?<![0-9])${String(count)}(?![0-9])`)
  const word = NUMBER_WORDS[count] as string | undefined
  return occurrences(hay, item).some((i) => {
    const stretch = hay.slice(Math.max(0, i - COUNT_WINDOW), i + nameCore(item).length + COUNT_WINDOW)
    return digits.test(stretch) || (word !== undefined && stretch.includes(` ${word} `)) || (count === 12 && stretch.includes(' dozen '))
  })
}

// ---- what a reading names ---------------------------------------------------------------------

export interface Named {
  kind: NameKind
  name: string
}

const named = (kind: NameKind, names: readonly (string | undefined)[]): Named[] => names.filter((name): name is string => name !== undefined).map((name) => ({ kind, name }))

export function namesIn(f: ReadingFields): Named[] {
  const steps = f.steps ?? []
  return [
    ...named('item', steps.flatMap((s) => [...(s.gives ?? []), ...(s.needs ?? [])].map((n) => n.item).concat(s.receives ?? []))),
    ...named('npc', steps.map((s) => s.npc)),
    ...named('zone', steps.map((s) => s.zone)),
    ...named('faction', steps.map((s) => s.gate?.faction)),
    ...named('item', (f.handIns ?? []).map((h) => h.item)),
    ...named('faction', (f.factionGates ?? []).map((g) => g.faction)),
    ...named('quest', f.prereqQuests ?? []),
    ...named('npc', (f.sayLines ?? []).map((l) => l.npc))
  ]
}

function countsIn(f: ReadingFields): { item: string; count: number }[] {
  const needs = [...(f.steps ?? []).flatMap((s) => [...(s.gives ?? []), ...(s.needs ?? [])]), ...(f.handIns ?? [])]
  return needs.filter((n): n is { item: string; count: number } => n.count !== undefined && n.count > 1)
}

function witnessText(w: Witness | undefined): string[] {
  if (!w) return []
  const steps = (w.steps ?? []).flatMap((s) => [s.npc ?? '', s.zone ?? '', ...(s.said ?? []), ...(s.given ?? []), ...(s.offered ?? []).map((o) => `${String(o.count ?? '')} ${o.item}`), ...(s.factions ?? []).map((x) => x.line)])
  return [w.giver ?? '', w.zone ?? '', ...steps, ...(w.lines ?? [])]
}

export function validateReading(f: ReadingFields, ctx: ValidateContext): Validation {
  const hay = pageHaystack(ctx.wikitext, witnessText(ctx.witness))
  const faults = new Set<string>()
  for (const { kind, name } of namesIn(f)) {
    if (!onPage(hay, name)) faults.add(`${kind} "${name}": not on the page`)
    else if (!ctx.resolves[kind](name)) faults.add(`${kind} "${name}": not in our data`)
  }
  for (const { item, count } of countsIn(f)) {
    if (!countNear(hay, item, count)) faults.add(`count ${String(count)} of "${item}": not on the page near it`)
  }
  const unmatched = [...faults]
  return { ok: unmatched.length === 0, unmatched }
}

// ---- our data ---------------------------------------------------------------------------------

function ruleNames(d: QuestDetail): { items: string[]; npcs: string[]; factions: string[] } {
  const steps = d.steps ?? []
  const items = [...steps.flatMap((s) => [...(s.gives ?? []), ...(s.needs ?? [])].map((n) => n.item)), ...steps.flatMap((s) => s.receives ?? []), ...(d.handIns ?? []).map((h) => h.item), ...(d.mentioned ?? [])]
  const npcs = [...steps.map((s) => s.npc), ...(d.sayLines ?? []).map((l) => l.npc)].filter((n): n is string => n !== undefined)
  const factions = [...steps.map((s) => s.gate?.faction), ...(d.factionGates ?? []).map((g) => g.faction)].filter((n): n is string => n !== undefined)
  return { items, npcs, factions }
}

/**
 * Our data for one quest: the name lists the pack uses, plus what the catalog entry and the rules
 * already carry for this page (an item with no item page that the catalog lists is ours too).
 */
export function resolverFor(names: QuestNames, catalog: QuestEntry, rules: QuestDetail): Resolves {
  const set = (list: readonly (string | undefined)[]): Set<string> => new Set(list.filter((n): n is string => n !== undefined).map(titleKey))
  const r = ruleNames(rules)
  const items = set([...(catalog.requiredItems ?? []), ...(catalog.rewards ?? []).map((x) => x.name), ...r.items])
  const npcs = set([catalog.giver, ...(catalog.relatedNpcs ?? []), ...r.npcs])
  const zones = set([catalog.startZone, ...(catalog.relatedZones ?? [])])
  const factions = set([...(catalog.factions ?? []).flatMap((h) => [h.name, h.label]), ...r.factions])
  return {
    item: (n) => names.isItem(n) || items.has(titleKey(n)),
    npc: (n) => names.isNpc(n) || npcs.has(titleKey(n)),
    zone: (n) => zoneEntryFor(n) !== null || names.isZone(n) || zones.has(titleKey(n)),
    faction: (n) => names.isFaction(n) || factions.has(titleKey(n)),
    quest: (n) => names.isQuest(n)
  }
}

// ---- log evidence (D17) -----------------------------------------------------------------------

const STAMP_RE = /^\[[^\]]*\]\s*/
const CHAT_RE = /\btells you\b|\btells (?:the )?(?:group|guild|raid|fellowship)\b|\btells [a-z]+:\d+|\bshouts\b|\bout of character\b|\bauctions\b|^You (?:tell|told|shout|auction)\b/i
const SAYS_RE = /^(.+?) (?:says|whispers)(?: to you)?,? '/
const ALLOWED_RE = [
  /^You say, '/,
  /^You (?:give|gave|hand) /,
  /^You have been given\b/,
  /^You complete the trade/,
  /^You receive /,
  /^-*You have looted /,
  /^You have been assigned the task /,
  /^Your task /,
  /^Your faction standing with /,
  /^You gain (?:party )?experience/,
  /^You have completed achievement/,
  /^You have entered /
]

/** Why one line may not be quoted, or undefined when it may. */
function lineFault(raw: string, held: ReadonlySet<string>, known: ReadonlySet<string>): string | undefined {
  const line = raw.trim().replace(STAMP_RE, '')
  const says = SAYS_RE.exec(line)
  if (!held.has(raw.trim())) return 'not a line of the witness file'
  if (CHAT_RE.test(line)) return "another player's chat, never quoted"
  if (says) return says[1] === 'You' || known.has(nameCore(says[1])) ? undefined : 'said by someone who is no NPC of this quest'
  return ALLOWED_RE.some((re) => re.test(line)) ? undefined : 'not dialogue, trade, loot, task or faction'
}

/** Fault lines for evidence a log override quotes; [] when every line may be quoted. */
export function evidenceFaults(lines: readonly string[], witness: Witness | undefined, npcs: readonly string[]): string[] {
  const named = [...npcs, witness?.giver, ...(witness?.steps ?? []).map((s) => s.npc)]
  const known = new Set(named.filter((n): n is string => n !== undefined).map((n) => nameCore(n)))
  const held = new Set((witness?.lines ?? []).map((l) => l.trim()))
  return lines.flatMap((raw) => {
    const fault = lineFault(raw, held, known)
    return fault === undefined ? [] : [`evidence "${raw}": ${fault}`]
  })
}
