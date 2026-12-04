/**
 * A faction gate whose line names no faction, named where the page or the step's NPC settles it. PURE.
 *
 * The Fiery Avenger (owner 2026-12-03: "uh, what faction?"): its checklist says "Give Inte Akera the
 * Soulfire ALONE ... Warmly Faction Needed" with no faction, while the page's lead says "You'll need
 * Warmly or higher [[Deepwater Knights]] faction for the turn ins." and the final hand-in "Warmly
 * Faction Needed with [[Deepwater Knights]]". The graph drew a dashed "Standing: Warmly" node beside
 * the real Deepwater Knights one.
 *
 * In order, each only when it names ONE faction:
 *   a. page   the faction the same page names for a required standing: a named gate elsewhere on the
 *             page (a step's, or a quest-wide one) or a requirement sentence that links a faction
 *             (`proseFactionGates`, plus "You'll need Warmly or higher [[X]] faction"). The header
 *             table's `Required Faction` names none and adds nothing. When the page names several, a
 *             named gate on a step with the same NPC decides.
 *   b. npc    the NPC's primary faction: the step's NPC (a quest-wide gate: the quest's one giver), its
 *             ONE mob page (questNpcMobs), the faction a kill lowers most. One lowered faction is it;
 *             several need a stated amount each and one strictly largest (Inte Akera: Deepwater
 *             Knights -750 over High Council of Erudin -112). Not the list's first entry: a mob page
 *             lists them in page order, often alphabetical (Brother Estle: four at -30, none primary).
 * Still several, or nothing: the gate stays unnamed, as before.
 *
 * A gate named here carries `factionFrom` ('page' | 'npc', and `factionNpc` for 'npc') so the screen
 * says where the name came from; the faction keeps the page's spelling when the page names it (so the
 * gate MERGES with the page's own named gate node: questTemplate.ts `gateKey`). Run on the FINAL
 * details, after any override, like the step facts (questStepFacts.ts); the review's corpus builds
 * without it (questReviewWork.ts), so a reader is shown only what the page states.
 */
import type { MobEntry } from '../../src/shared/mobTypes'
import { decodeFactionAmount } from '../../src/shared/mobFactionAmounts'
import { questFactionName, squashFactionName } from '../../src/shared/quests/questFactionNames'
import type { QuestDetail, QuestFactionGate, QuestStep } from '../../src/shared/quests/types'
import { linkTargets, stripMarkup } from './questPage'
import { proseFactionGates } from './questProseGate'

const WORD = String.raw`(?:ally|warmly|kindly|amiabl[ey]|indifferent|apprehensive|dubious|threatening)`
/** "You'll need Warmly or higher [[Deepwater Knights]] faction", "need at least Kindly [[Coldain]] faction". */
const NEED_RE = new RegExp(String.raw`\bneeds?\s+(?:at least\s+)?${WORD}(?:\s+or\s+(?:higher|better|above))?\s+([^.]{2,60}?)\s+faction\b`, 'i')
const NOT_RE = /\b(?:not|n't|no longer|without)\b|\?/i

/** One key per faction past spelling (questMarks.ts `factionSquash`, without its imports). */
const factionSquash = (name: string): string => squashFactionName(questFactionName(name))

/** The factions a page's own requirement sentences name, page order, one per faction. */
export function pageGateFactions(wikitext: string, isFaction: (name: string) => boolean): string[] {
  const named = proseFactionGates(wikitext, isFaction, new Set()).flatMap((g) => (g.faction === undefined ? [] : [g.faction]))
  for (const line of wikitext.replace(/\r\n/g, '\n').split('\n')) {
    const t = line.trim()
    if (t.startsWith('|') || t.startsWith('!')) continue
    const text = stripMarkup(line)
    const m = NEED_RE.exec(text)
    // "You do not need ...": the sentence up to the match says no
    if (!m || NOT_RE.test(text.slice(Math.max(0, text.lastIndexOf('.', m.index) + 1), m.index + m[0].length))) continue
    const linked = linkTargets(line).filter((l) => isFaction(l) && m[1].toLowerCase().includes(l.toLowerCase()))
    if (linked.length === 1) named.push(linked[0])
  }
  return distinct(named)
}

/** One spelling per faction (`factionSquash`), the first met. */
function distinct(names: readonly string[]): string[] {
  const seen = new Map<string, string>()
  for (const n of names) if (!seen.has(factionSquash(n))) seen.set(factionSquash(n), n)
  return [...seen.values()]
}

/** The faction a kill of this mob lowers most, when its page settles one. */
export function primaryFaction(mob: Pick<MobEntry, 'factions' | 'factionAmounts'>): string | undefined {
  const lowered = (mob.factions ?? []).flatMap((faction, i) => {
    const hit = decodeFactionAmount(mob.factionAmounts?.[i] ?? '-')
    return hit.side === 'lowers' ? [{ faction, size: hit.min === undefined || hit.unconfirmed ? undefined : -hit.min }] : []
  })
  if (lowered.length === 1) return lowered[0].faction
  if (lowered.length === 0 || lowered.some((l) => l.size === undefined)) return undefined
  const top = Math.max(...lowered.map((l) => l.size ?? 0))
  const best = lowered.filter((l) => l.size === top)
  return best.length === 1 ? best[0].faction : undefined
}

export interface GateNameCtx {
  /** the factions the page's requirement sentences name (`pageGateFactions`) */
  stated: readonly string[]
  /** the quest's one giver (questDetail.ts `cellNpcs`), for a quest-wide gate */
  giver?: string
  /** the ONE mob page an NPC name stands for (questNpcPack.ts `questNpcMobs`) */
  mob: (npc: string) => Pick<MobEntry, 'factions' | 'factionAmounts'> | undefined
}

interface Named {
  faction: string
  /** the step's NPC, for a step's gate */
  npc?: string
}

/** The page's own named gates and sentences: what rule a reads. Gates named by this module do not count. */
function pageNamed(d: QuestDetail, ctx: GateNameCtx): Named[] {
  const own = (g: QuestFactionGate | undefined): g is QuestFactionGate & { faction: string } => g?.faction !== undefined && g.factionFrom === undefined
  return [
    ...(d.steps ?? []).flatMap((s) => (own(s.gate) ? [{ faction: s.gate.faction, npc: s.npc }] : [])),
    ...(d.factionGates ?? []).filter(own).map((g) => ({ faction: g.faction })),
    ...ctx.stated.map((faction) => ({ faction }))
  ]
}

/** The name an unnamed gate takes, or undefined. `npc`: the step's NPC, or the giver for a quest-wide gate. */
function nameFor(named: readonly Named[], npc: string | undefined, step: boolean, ctx: GateNameCtx): Pick<QuestFactionGate, 'faction' | 'factionFrom' | 'factionNpc'> | undefined {
  const all = distinct(named.map((n) => n.faction))
  if (all.length === 1) return { faction: all[0], factionFrom: 'page' }
  const same = step && npc !== undefined ? distinct(named.filter((n) => n.npc === npc).map((n) => n.faction)) : []
  if (same.length === 1) return { faction: same[0], factionFrom: 'page' }
  const mob = npc === undefined ? undefined : ctx.mob(npc)
  const primary = mob === undefined ? undefined : primaryFaction(mob)
  if (primary === undefined || npc === undefined) return undefined
  // the page's own spelling of that faction, so the gate merges with the page's named one
  const spelled = all.find((f) => factionSquash(f) === factionSquash(primary)) ?? primary
  return { faction: spelled, factionFrom: 'npc', factionNpc: npc }
}

function named(g: QuestFactionGate, name: ReturnType<typeof nameFor>): QuestFactionGate {
  // the faction first, as a gate the page names reads in the file
  return name === undefined ? g : { faction: name.faction, ...g, ...name }
}

/** The detail with each unnamed gate named where rule a or b settles it. Gates already named are left as they are. */
export function withGateFactions(d: QuestDetail, ctx: GateNameCtx): QuestDetail {
  const unnamed = (g: QuestFactionGate | undefined): g is QuestFactionGate => g !== undefined && g.faction === undefined
  if (!(d.steps ?? []).some((s) => unnamed(s.gate)) && !(d.factionGates ?? []).some(unnamed)) return d
  const known = pageNamed(d, ctx)
  const out: QuestDetail = { ...d }
  if (d.steps) out.steps = d.steps.map((s): QuestStep => (unnamed(s.gate) ? { ...s, gate: named(s.gate, nameFor(known, s.npc, true, ctx)) } : s))
  if (d.factionGates) out.factionGates = mergedGates(d.factionGates.map((g) => (unnamed(g) ? named(g, nameFor(known, ctx.giver, false, ctx)) : g)))
  return out
}

/** Quest-wide gates stay one per faction (questProseGate.ts `strictestGates`): a gate named here that repeats one the page names goes. */
function mergedGates(gates: readonly QuestFactionGate[]): QuestFactionGate[] {
  const key = (g: QuestFactionGate): string => (g.faction === undefined ? '' : factionSquash(g.faction) + ':' + g.standing)
  return gates.filter((g, i) => g.faction === undefined || g.factionFrom === undefined || !gates.some((o, j) => j !== i && key(o) === key(g) && (o.factionFrom === undefined || j < i)))
}
