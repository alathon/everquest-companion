// shared/quests/questFactionNames.ts — a faction name as a quest page writes it, and the faction the
// game's own faction list calls it. PURE, no dependency beyond the join key.
//
// The step keeps the page's spelling on screen (D14). Every lookup goes through `questFactionName`
// (or `factionSquash`, questMarks.ts, which folds through it): the player's standing
// (`standingFor`), the don't-care mark (`isIgnored`), and a link.
//
// Two rules and one table, each row proved by committed data, never by memory of the game:
//   - `Mayong Mistmoore (Faction)`: the wiki's disambiguation suffix is no part of the name.
//   - Spelling (case, spaces, a leading "the", punctuation) is `factionSquash`'s business.
//   - FACTION_ALIASES: names the export never writes, each the SAME faction as an export name by a
//     committed source: a wiki redirect in `scripts/sources/cache/redirects/redirects.json` from the
//     page's name to the export's, or the wiki's own faction page. The export's names are those of the
//     committed faction dump `tests/fixtures/Drywrought_oggok-WAR-Factions.txt`; the test proves each
//     row's evidence and target.
// A name the export does not know (a Kunark or Velious faction: Legion of Cabilis, Truespirit) stays
// as written: it is no misspelling, the game has no such faction yet.

import { factionNameKey } from '../outputs/factions'

/** Letters and digits of the join key, a leading "the" off: one key for every spelling. */
export function squashFactionName(name: string): string {
  return factionNameKey(name).replace(/^the\s+/, '').replace(/[^a-z0-9]/g, '')
}

export interface FactionAlias {
  /** a page's spelling (any spelling of it: the key is its squash) */
  from: string
  /** the faction dump's name */
  to: string
  /** the committed source that proves it */
  evidence: 'redirect' | 'faction page'
}

/** Names the export never writes, each proved the same faction as an export name (2026-12-03, the quest pack's 303 step faction names). */
export const FACTION_ALIASES: readonly FactionAlias[] = [
  // redirects.json: `Coalition of TradeFolk III` and `Coalition of Tradefolk Ill` -> Coalition of Tradefolk Underground
  { from: 'Coalition of TradeFolk III', to: 'Coalition of Tradefolk Underground', evidence: 'redirect' },
  { from: 'Coalition of Tradefolk Ill', to: 'Coalition of Tradefolk Underground', evidence: 'redirect' },
  { from: 'Hall of the Ebon Mask', to: 'Ebon Mask', evidence: 'redirect' },
  { from: 'QRG Protected Animals', to: 'Surefall Protected Animals', evidence: 'redirect' },
  { from: 'Residents of Karanas', to: 'Karana Residents', evidence: 'redirect' },
  { from: 'Qeynos Citizen', to: 'Qeynos Citizens', evidence: 'redirect' },
  // the wiki's faction page `Temple Of Sol Ro` (scripts/sources/cache/pages/page-37958.wikitext): every
  // zone and mob it raises is the Temple of Solusek Ro's; the export has `Temple of Solusek Ro`, no `Sol Ro`
  { from: 'Temple Of Sol Ro', to: 'Temple of Solusek Ro', evidence: 'faction page' }
]

const BY_KEY: ReadonlyMap<string, string> = new Map(FACTION_ALIASES.map((a) => [squashFactionName(a.from), a.to]))

const SUFFIX_RE = /\s*\(faction\)\s*$/i

/** The faction a page's name stands for, in the game's own spelling where a committed source proves it; else the name, its `(Faction)` suffix off. */
export function questFactionName(name: string): string {
  const bare = name.replace(SUFFIX_RE, '').trim()
  return BY_KEY.get(squashFactionName(bare)) ?? bare
}

/**
 * A value kept by faction name, for a page's spelling of one: the join key first, then past spelling and through
 * the alias table. `standingFor` and `standingPointsFor` (questPageView.ts) and the gate reading
 * (questFactionCon.ts) all look a faction up through this one function.
 */
export function factionLookup<T>(byName: Readonly<Record<string, T>>, faction: string | undefined): T | undefined {
  if (faction === undefined) return undefined
  const key = factionNameKey(faction)
  for (const [name, v] of Object.entries(byName)) if (factionNameKey(name) === key) return v
  // past spelling, and through the committed aliases (`Temple Of Sol Ro` is `Temple of Solusek Ro`)
  const squashed = squashFactionName(questFactionName(faction))
  for (const [name, v] of Object.entries(byName)) if (squashFactionName(questFactionName(name)) === squashed) return v
  return undefined
}

/** One faction under two spellings (a page's run-together name, an alias): the test `factionLookup` makes. */
export const sameFaction = (a: string, b: string): boolean => factionNameKey(a) === factionNameKey(b) || squashFactionName(questFactionName(a)) === squashFactionName(questFactionName(b))
