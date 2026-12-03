// quest-unresolved.mts — the names the quest pack does not resolve in our data, split for the owner's
// Wiki Gaps list. Offline, zero wiki requests, no model. Prints Markdown.
//
//   npx tsx scripts/quest-unresolved.mts
//
// After scripts/sources/questResolve.ts's steps (exact, case, redirect, fragment, article, number,
// spacing) what is left is split by fixed rules, never by reading the page:
//   ambiguous   a step found two or more records (an item, an NPC the quest's zones do not settle, a city
//               name the zone table refuses: `Qeynos`)
//   generic     a word that is no name: starts lower-case (`letter`, `his head`), one capitalised
//               common word (`Head`, `Journal`), a group (`Goblins`, `Various Troopers`)
//   spell       a spell's name where an item goes (the page names the spell, no scroll page exists)
//   not an NPC  an item, a note or a quest page written where an NPC goes (a faction: an NPC's name)
//   place       a place inside a zone, a short form or a misspelling: an alias in src/shared/zones.ts fixes it
//   wiki gap    a proper name no page of our data carries: a page to write, or a scrape to widen
// docs/community/agent/QUEST_REVIEW.md, "Names our data spells otherwise".

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isMain } from './sources/isMain'
import { itemNameIndex } from './sources/questItemPack'
import { npcMiss } from './sources/questNpcPack'
import { buildQuestPack, ITEM_WHERE_FILE } from './sources/questPack'
import { questFactionName, squashFactionName } from '../src/shared/quests/questFactionNames'
import type { QuestPack } from './sources/questPack'
import { readQuestPackInputs } from './sources/questPackInputs'
import type { QuestPackInputs } from './sources/questPackInputs'
import { readQuestReviews } from './sources/questReviewStore'
import { zoneEntryFromCatalog } from '../src/shared/zones'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

export type Why = 'ambiguous' | 'generic' | 'spell' | 'not an NPC' | 'not a faction' | 'place' | 'wiki gap'

/** A placeholder where one NPC goes. */
const PLACEHOLDER_RE = /\b(?:various|others?|mobs?|numerous|any|type)\b|\d\+/i
const GENERIC_STARTS = /^(?:[a-z]|(?:a|an|the|his|her|your|this|that) )/

/** An item: lower-case first, or one capitalised common word (`Head`, `Journal`): no name. */
export function isGenericItem(name: string): boolean {
  return GENERIC_STARTS.test(name) || /^[A-Z][a-z]+$/.test(name)
}

/** The singular of a plural last word, or undefined when the word is no plural. */
function singularOf(word: string): string | undefined {
  const w = word.toLowerCase()
  if (w.endsWith("men")) return `${w.slice(0, -3)}man`
  if (w.endsWith("ves")) return `${w.slice(0, -3)}f`
  if (w.endsWith("ies")) return `${w.slice(0, -3)}y`
  return /[^s]s$/.test(w) ? w.slice(0, -1) : undefined
}

/**
 * An NPC: lower-case first, a placeholder (`Various Troopers`, `ToV East Mobs`), or a group: a plural
 * whose singular is a word of the mob pages' in-game names (`Giants`, `Unkempt Druids`). A single
 * capitalised word is a proper name here (`Arlena`, `Stanos`).
 */
export function isGenericNpc(name: string, mobWords: ReadonlySet<string>): boolean {
  if (GENERIC_STARTS.test(name) || PLACEHOLDER_RE.test(name) || /^[A-Z]{2,4}$/.test(name)) return true
  const one = singularOf(name.split(/\s+/).pop() ?? '')
  return one !== undefined && mobWords.has(one)
}

export interface Unresolved {
  kind: 'item' | 'npc' | 'zone' | 'faction'
  name: string
  why: Why
  quests: string[]
}

function questsNaming(pack: QuestPack, has: (json: string) => boolean): string[] {
  return Object.entries(pack.details)
    .filter(([, d]) => has(JSON.stringify(d)))
    .map(([page]) => page)
}

function itemWhy(name: string, ambiguous: boolean, spells: ReadonlySet<string>): Why {
  if (ambiguous) return 'ambiguous'
  if (spells.has(name.replace(/^(?:spell|song): /i, '').toLowerCase())) return 'spell'
  return isGenericItem(name) ? 'generic' : 'wiki gap'
}

function unresolvedItems(inp: QuestPackInputs, pack: QuestPack): Unresolved[] {
  const items = itemNameIndex(inp.items, inp.names)
  const spells = new Set(readSpells().map((s) => s.toLowerCase()))
  return Object.entries(pack.items)
    .filter(([, info]) => info.noPage)
    .map(([name]) => ({ kind: 'item', name, why: itemWhy(name, items.resolve(name)?.ambiguous !== undefined, spells), quests: questsNaming(pack, (j) => j.includes(JSON.stringify(name))) }))
}

function unresolvedNpcs(inp: QuestPackInputs, pack: QuestPack): Unresolved[] {
  const npcSrc = { quests: inp.quests, details: pack.details, mobs: inp.mobs, redirects: inp.redirects }
  const mobWords = new Set(inp.mobs.flatMap((m) => m.name.toLowerCase().split(/[^a-z']+/)).filter((w) => w.length > 2))
  const why = (name: string): Why => {
    if (inp.names.isItem(name) || inp.names.isQuest(name) || /^User:|\b(?:note|letter|parchment|summons)$/i.test(name)) return 'not an NPC'
    if (npcMiss(npcSrc, name).why === 'ambiguous') return 'ambiguous'
    return isGenericNpc(name, mobWords) ? 'generic' : 'wiki gap'
  }
  return Object.entries(pack.npcs)
    .filter(([, info]) => info.noPage)
    .map(([name]) => ({ kind: 'npc', name, why: why(name), quests: questsNaming(pack, (j) => j.includes(`"npc":${JSON.stringify(name)}`)) }))
}

/** name -> the quest pages that write it, for every name `pick` takes out of a detail. */
function namesIn(pack: QuestPack, pick: (d: QuestPack['details'][string]) => (string | undefined)[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>()
  for (const [page, d] of Object.entries(pack.details)) {
    for (const name of pick(d)) if (name !== undefined) out.set(name, (out.get(name) ?? new Set()).add(page))
  }
  return out
}

function unresolvedPlaces(inp: QuestPackInputs, pack: QuestPack): Unresolved[] {
  const known = new Set(inp.mobs.flatMap((m) => m.factions ?? []).map((f) => squashFactionName(questFactionName(f))))
  const zones = namesIn(pack, (d) => (d.steps ?? []).map((s) => s.zone).filter((z) => z !== undefined && zoneEntryFromCatalog(z) === null))
  const factions = namesIn(pack, (d) =>
    [...(d.steps ?? []).flatMap((s) => [...(s.factions ?? []).map((x) => x.faction), s.gate?.faction]), ...(d.factionGates ?? []).map((g) => g.faction)].filter(
      (f) => f !== undefined && !known.has(squashFactionName(questFactionName(f)))
    )
  )
  // A city the zone table refuses on purpose (one name, several zones) is ambiguous; anything else is a place to alias.
  return [
    ...[...zones].map(([name, pages]): Unresolved => ({ kind: 'zone', name, why: inp.names.isZone(name) ? 'ambiguous' : 'place', quests: [...pages] })),
    ...[...factions].map(([name, pages]): Unresolved => ({ kind: 'faction', name, why: inp.names.isNpc(name) ? 'not a faction' : 'wiki gap', quests: [...pages] }))
  ]
}

export function unresolvedNames(inp: QuestPackInputs, pack: QuestPack): Unresolved[] {
  return [...unresolvedItems(inp, pack), ...unresolvedNpcs(inp, pack), ...unresolvedPlaces(inp, pack)]
}

function readSpells(): string[] {
  return (JSON.parse(readFileSync(join(ROOT, 'src/main/data/spells.json'), 'utf8')) as { spells: { name: string }[] }).spells.map((s) => s.name)
}

const ORDER: Why[] = ['wiki gap', 'generic', 'ambiguous', 'spell', 'not an NPC', 'not a faction', 'place']

export function unresolvedMarkdown(list: readonly Unresolved[]): string {
  const lines: string[] = []
  for (const kind of ['item', 'npc', 'zone', 'faction'] as const) {
    const mine = list.filter((u) => u.kind === kind)
    lines.push(`### ${kind === 'npc' ? 'NPCs' : `${kind[0].toUpperCase()}${kind.slice(1)}s`} (${String(mine.length)})`, '')
    for (const why of ORDER) {
      const rows = mine.filter((u) => u.why === why).sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1))
      if (rows.length === 0) continue
      lines.push(`- **${why}** (${String(rows.length)}): ${rows.map((u) => `${u.name}${u.quests.length > 0 ? ` (${u.quests.slice(0, 2).join('; ')}${u.quests.length > 2 ? '; ...' : ''})` : ''}`).join(' | ')}`)
    }
    lines.push('')
  }
  return lines.join('\n')
}

function main(): void {
  const inp = readQuestPackInputs(ROOT)
  const where = JSON.parse(readFileSync(join(ROOT, ITEM_WHERE_FILE), 'utf8')) as Parameters<typeof buildQuestPack>[1]
  const pack = buildQuestPack(inp, where, readQuestReviews(ROOT))
  process.stdout.write(unresolvedMarkdown(unresolvedNames(inp, pack)))
}

if (isMain(import.meta.url)) main()
