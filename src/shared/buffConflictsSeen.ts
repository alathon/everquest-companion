// buffConflictsSeen.ts - THE LOCAL CONFLICT MAP: BUFF PAIRS THE PLAYER'S OWN LOGS SHOW BLOCKING (fork #13).
//
// The owner (2026-11-30), after the suggested Buff set put Infusion of Spirit beside Strength,
// Dexterity and Stamina: "is there any way from the spell information that tells us they don't
// stack?", then "if not, make sure that the tool reads spell blocked messages and keeps a local
// conflict mapping". The client's own spell file says that pair stacks and the game refuses it, so
// the game's refusal is the evidence: "Your Strength spell did not take hold. (Blocked by Harnessing
// of Spirit.)".
//
// WHERE IT COMES FROM. The engine's `buffConflicts` module counts every (spell, blocker) such a line
// names over the whole log (`BuffConflictsSnap.pairs`). Main files them in `<userData>/
// buff-conflicts-seen.json` (`src/main/ipc/buffConflictsSeen.ts`), one bucket per log read: the key
// is the log's file name and the log clock of its first line, because the engine re-reads the whole
// log every start, so a bucket is REPLACED by the next read of the same log, never added to (the
// resist ledger's rule, AGENTS.md JOS-231). Other buckets (other characters, a log since archived)
// are kept as they are. The map is the sum of the buckets. It stays on the player's machine.
//
// HOW THE SOLVER READS IT (`seenConflicts`). A pair is a conflict in both tiers, before the client
// file's verdict, as `spellStackSeen.ts conflictsAsSeen` is. It is matched by name, rank folded
// ("Strength VI" is Strength), always. It is matched by LINE too (both spells have a shipped line,
// `UnlockSpell.line`) only when one of the two has no client view (`has(a, b, exact)`, `exact`
// false): two rungs of one line can stack differently, so where the client file speaks for both, a
// seen pair names only the rungs it was seen between. "Strength blocked by Harnessing of Spirit"
// does not keep Infusion of Spirit (the newer rung) apart from Strength: Infusion stacks with
// Strength, Dexterity and Talisman of Altuna (owner's log 2026-11-22).
//
// Pure. Tests: tests/buffConflictsSeen.test.mts.

import type { BuffConflictPair } from './buffConflicts'
import { parseSpellRank, spellLineKey } from './spellLines'

/** One (spell, blocker) pair: base names, how many lines named it, the newest one's log clock. */
export interface SeenBlockPair {
  spell: string
  blocker: string
  count: number
  lastTs: number
}

/** One log read's pairs. `key` is `sourceKey(logName, since)`. */
export interface SeenBlocksSource {
  key: string
  pairs: SeenBlockPair[]
}

/** `buff-conflicts-seen.json`. */
export interface SeenBlocksFile {
  version: number
  sources: SeenBlocksSource[]
}

export const SEEN_BLOCKS_VERSION = 1

export function emptySeenBlocks(): SeenBlocksFile {
  return { version: SEEN_BLOCKS_VERSION, sources: [] }
}

/** The bucket key of one log read: the log's file name and the log clock of its first line. */
export function sourceKey(logName: string, since: number): string {
  return `${logName.toLowerCase()}|${String(since)}`
}

/** A pair's identity: both names rank folded and case folded, apostrophes dropped. */
function pairKey(spell: string, blocker: string): string {
  return `${spellLineKey(spell)}\u0000${spellLineKey(blocker)}`
}

/**
 * The engine's pairs as the map keeps them: names rank folded to the base ("Strength VI" ->
 * "Strength"), pairs that fold together summed, a pair of one spell with itself dropped (a refresh
 * refused by its own rung is no conflict between two buffs). Newest first.
 */
export function foldEnginePairs(raw: readonly BuffConflictPair[]): SeenBlockPair[] {
  const out = new Map<string, SeenBlockPair>()
  for (const p of raw) {
    const spell = parseSpellRank(p.spell).base
    const blocker = parseSpellRank(p.blockedBy).base
    if (spell === '' || blocker === '' || spellLineKey(spell) === spellLineKey(blocker)) continue
    addPair(out, { spell, blocker, count: p.count, lastTs: p.lastTs })
  }
  return newestFirst(out)
}

function addPair(into: Map<string, SeenBlockPair>, p: SeenBlockPair): void {
  const key = pairKey(p.spell, p.blocker)
  const had = into.get(key)
  if (had === undefined) into.set(key, { ...p })
  else into.set(key, { ...had, count: had.count + p.count, lastTs: Math.max(had.lastTs, p.lastTs) })
}

function newestFirst(pairs: Map<string, SeenBlockPair>): SeenBlockPair[] {
  return [...pairs.values()].sort((a, b) => b.lastTs - a.lastTs || a.spell.localeCompare(b.spell))
}

/** The file with one source's pairs replaced (an empty list drops the source). */
export function withSource(file: SeenBlocksFile, key: string, pairs: readonly SeenBlockPair[]): SeenBlocksFile {
  const others = file.sources.filter((s) => s.key !== key)
  return { version: file.version, sources: pairs.length === 0 ? others : [...others, { key, pairs: [...pairs] }] }
}

/**
 * The file with the engine's newest pairs filed under the log they came from, or null when the
 * snapshot has none to file (an engine built before the pairs, a fold that has read no line yet).
 */
export function withEngineSnap(
  file: SeenBlocksFile,
  logName: string,
  snap: { pairs?: readonly BuffConflictPair[]; since?: number | null } | null | undefined
): SeenBlocksFile | null {
  if (snap?.pairs === undefined || typeof snap.since !== 'number') return null
  return withSource(file, sourceKey(logName, snap.since), foldEnginePairs(snap.pairs))
}

/** How many blocked lines the engine's pairs count: moves exactly when a pair is added or counted. */
export function enginePairsStamp(pairs: readonly BuffConflictPair[] | undefined): number {
  return (pairs ?? []).reduce((n, p) => n + p.count, 0)
}

/** Every source summed: the map the solver reads. Newest first. */
export function poolSeenBlocks(file: SeenBlocksFile): SeenBlockPair[] {
  const out = new Map<string, SeenBlockPair>()
  for (const s of file.sources) for (const p of s.pairs) addPair(out, p)
  return newestFirst(out)
}

function isPair(v: unknown): v is SeenBlockPair {
  if (typeof v !== 'object' || v === null) return false
  const p = v as Partial<SeenBlockPair>
  return typeof p.spell === 'string' && typeof p.blocker === 'string' && typeof p.count === 'number' && typeof p.lastTs === 'number'
}

function readSource(v: unknown): SeenBlocksSource | null {
  if (typeof v !== 'object' || v === null) return null
  const s = v as { key?: unknown; pairs?: unknown }
  if (typeof s.key !== 'string' || !Array.isArray(s.pairs)) return null
  return { key: s.key, pairs: s.pairs.filter(isPair) }
}

/** The parsed file, or null when it is not ours or not this version. */
export function readSeenBlocks(v: unknown): SeenBlocksFile | null {
  if (typeof v !== 'object' || v === null) return null
  const f = v as { version?: unknown; sources?: unknown }
  if (f.version !== SEEN_BLOCKS_VERSION || !Array.isArray(f.sources)) return null
  const sources = f.sources.map(readSource).filter((s): s is SeenBlocksSource => s !== null)
  return { version: SEEN_BLOCKS_VERSION, sources }
}

// =================================================================================================
// THE SOLVER'S QUESTION
// =================================================================================================

/** The fields a buff is matched on: its name and its shipped ladder's line. */
export interface SeenSpell {
  name: string
  line?: string
}

/** The map as the solver asks it: do these two buffs block each other in the player's logs? */
export interface SeenConflicts {
  /**
   * The pair as seen blocking. By name always; by LINE only when `exact` is false (no client view for
   * one of them): two rungs of one line can stack differently (Harnessing of Spirit blocks Strength,
   * Infusion of Spirit does not, owner's log 2026-11-22 and 2026-11-30), so where the client file
   * speaks for each rung, a seen pair names only the rungs it was seen between.
   */
  has(a: SeenSpell, b: SeenSpell, exact?: boolean): boolean
  /** How many pairs the map holds. */
  size: number
}

const both = (a: string, b: string): string => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`)

/**
 * The map indexed for the solver. `spells` names each spell's shipped line (rank folded, so
 * "Strength VI" finds Strength's line); a pair whose two spells both have one makes the two lines
 * conflict, and every pair also matches its two names.
 */
export function seenConflicts(
  pairs: readonly SeenBlockPair[],
  spells: readonly { name: string; line?: string }[]
): SeenConflicts {
  const lineOf = new Map<string, string>()
  for (const s of spells) if (s.line !== undefined && !lineOf.has(spellLineKey(s.name))) lineOf.set(spellLineKey(s.name), s.line)
  const names = new Set<string>()
  const lines = new Set<string>()
  for (const p of pairs) {
    const a = spellLineKey(p.spell)
    const b = spellLineKey(p.blocker)
    names.add(both(a, b))
    const la = lineOf.get(a)
    const lb = lineOf.get(b)
    if (la !== undefined && lb !== undefined) lines.add(both(la, lb))
  }
  return {
    size: pairs.length,
    has(a, b, exact = false) {
      if (names.has(both(spellLineKey(a.name), spellLineKey(b.name)))) return true
      return !exact && a.line !== undefined && b.line !== undefined && lines.has(both(a.line, b.line))
    }
  }
}
