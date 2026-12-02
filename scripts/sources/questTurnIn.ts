/**
 * The hand-in a checklist states in its lead-in rather than on a line of its own. PURE.
 *
 * An armour-set page lists one part per piece and says once who takes them all:
 *
 *   Turn-ins to [[Cobi Frostbeard]] in [[Thurgadin]].{{CheckboxList}}
 *   *[[Rowyl's Circlet of Nature]]
 *   :*[[Eroded Leather Cap]]
 *   :*3x [[Crushed Onyx Sapphire]]
 *
 * or, with a heading per piece, `Turn the following in to [[Blaize the Radiant]]` above each list.
 * Each such part ends in one `give` step: the part's own items, to the NPC the lead-in names (else
 * the quest's one giver), in the zone it names, for the piece when the part is named after one of
 * the quest's rewards. The step's text is written here, not taken from the page.
 *
 * A SET PAGE is a page where two parts or more are each named after a different reward ("Boots" for
 * [[Trooper Scale Boots]] counts). On those the page's hand-ins are summed over the parts: two
 * pieces that take one and two [[Galvanized Platinum Bar]] take three, not two.
 */
import type { QuestItemNeed, QuestStep } from '../../src/shared/quests/types'
import { linksIn, normalizeLine, numberOf, tokenize, withoutMarks } from './questLine'
import type { QuestNames } from './questNames'
import { StepMemory } from './questStepMemory'

export interface TurnInGroup {
  part: string | undefined
  block: number
  /** the lead-in's wikitext */
  intro: string
  /** the items of the part's shallowest item lines */
  needs: QuestItemNeed[]
  depth: number
  /** where its hand-in goes: after the part's last step */
  at: number
  /** a line of the list named nothing this reader took: the list is not known whole */
  partial?: true
}

export interface TurnInSeeds {
  names: QuestNames
  npcs: readonly string[]
  /** the quest's giver, when the header names exactly one */
  giver?: string
  rewards: readonly string[]
}

/** A lead-in that says the things are handed over, not only that they are needed (`Requires:`). */
const HANDED_RE = /\b(?:turn|hand|giv|bring|return|deliver)\w*|\bwants?\b/i
/** The number of things a lead-in counts: `the following four items`, `these 4 items`, `all four heads`. */
const COUNTED_RE = /\b(?:following|these|those|all|the)\s+(\d+|two|three|four|five|six|seven|eight)\s+[a-z]+/i

const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/['`’]s\b/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w !== '' && w !== 'the' && w !== 'of')
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w))

/** The reward a part is named after: the same name, else the one reward whose name holds every word of it. */
export function rewardOfPart(part: string | undefined, rewards: readonly string[]): string | undefined {
  if (part === undefined) return undefined
  const key = part.trim().toLowerCase()
  const same = rewards.find((r) => r.toLowerCase() === key)
  if (same !== undefined) return same
  const words = wordsOf(part)
  if (words.length === 0) return undefined
  const holding = rewards.filter((r) => {
    const have = new Set(wordsOf(r))
    return words.every((w) => have.has(w))
  })
  return holding.length === 1 ? holding[0] : undefined
}

/** The parts of a page that are each named after a different reward; a set page has two or more. */
export function setParts(steps: readonly QuestStep[], rewards: readonly string[]): Map<string, string> {
  const out = new Map<string, string>()
  const taken = new Set<string>()
  for (const part of new Set(steps.map((s) => s.part))) {
    const reward = rewardOfPart(part, rewards)
    if (part === undefined || reward === undefined || taken.has(reward)) continue
    taken.add(reward)
    out.set(part, reward)
  }
  return out.size >= 2 ? out : new Map<string, string>()
}

const TO_NAME_RE = /\bto\s+((?:[A-Z][\w`'-]*)(?:\s+(?:[A-Z][\w`'-]*|of|the))*)/
const IN_PLACE_RE = /\bin\s+(?:the\s+)?(?=[A-Z])/

/** Who a lead-in says takes the things, and where: its linked NPC and zone, else names it writes plainly. */
function introWho(intro: string, seeds: TurnInSeeds): { npc?: string; zone?: string } {
  const tok = tokenize(normalizeLine(intro))
  const links = linksIn(tok.t, tok.links)
  const plain = withoutMarks(tok.t)
  const memory = new StepMemory()
  for (const npc of seeds.npcs) memory.noteNpc(npc)
  const named = TO_NAME_RE.exec(plain)
  const npc = links.find((l) => seeds.names.isNpc(l.target))?.target ?? (named ? memory.npcAtStart(named[1])?.name : undefined)
  const place = IN_PLACE_RE.exec(plain)
  const zone =
    links.find((l) => seeds.names.isZone(l.target) && l.target !== npc)?.target ??
    (place ? seeds.names.zoneAtStart(plain.slice(place.index + place[0].length)) : undefined)
  return { npc: npc ?? seeds.giver, zone: zone?.trim() }
}

/** Each item once, its counts added up. */
function oneEach(needs: readonly QuestItemNeed[]): QuestItemNeed[] {
  const total = new Map<string, number>()
  for (const n of needs) total.set(n.item, (total.get(n.item) ?? 0) + (n.count ?? 1))
  return [...total].map(([item, count]) => (count > 1 ? { item, count } : { item }))
}

const listed = (needs: readonly QuestItemNeed[]): string => needs.map((n) => (n.count ? `${String(n.count)}x ${n.item}` : n.item)).join(', ')

/** The hand-in a group's lead-in states, as a step without id or order; undefined when it states none clearly. */
export function turnInStep(g: TurnInGroup, seeds: TurnInSeeds): Omit<QuestStep, 'id' | 'order'> | undefined {
  if (g.needs.length === 0 || g.partial || !HANDED_RE.test(g.intro)) return undefined
  const reward = rewardOfPart(g.part, seeds.rewards)
  // A part named for something else (an item with its own sub-list) is not what the lead-in is about.
  if (g.part !== undefined && reward === undefined) return undefined
  const who = introWho(g.intro, seeds)
  if (who.npc === undefined) return undefined
  // Four lines that each name a [[Rune of Clay]] are four of one item.
  const gives = oneEach(g.needs)
  if (!countsWhatWasRead(g.intro, gives)) return undefined
  const step: Omit<QuestStep, 'id' | 'order'> = { kind: 'give', text: `Give ${listed(gives)} to ${who.npc}`, npc: who.npc, gives }
  return placed(step, { part: g.part, zone: who.zone, yields: reward ?? onlyReward(g, seeds) })
}

/** With no parts and one reward, the list is what that reward takes. */
function onlyReward(g: TurnInGroup, seeds: TurnInSeeds): string | undefined {
  return g.part === undefined && seeds.rewards.length === 1 ? seeds.rewards[0] : undefined
}

type Bare = Omit<QuestStep, 'id' | 'order'>

function placed(step: Bare, at: { part?: string; zone?: string; yields?: string }): Bare {
  if (at.part !== undefined) step.part = at.part
  if (at.zone !== undefined) step.zone = at.zone
  if (at.yields !== undefined) step.receives = [at.yields]
  return step
}

/** A lead-in that counts its things (`the following four items`) must count what was read: the items, or their numbers added up. */
function countsWhatWasRead(intro: string, gives: readonly QuestItemNeed[]): boolean {
  const counted = COUNTED_RE.exec(withoutMarks(tokenize(normalizeLine(intro)).t))
  if (!counted) return true
  const stated = numberOf(counted[1])
  return stated === gives.length || stated === gives.reduce((n, x) => n + (x.count ?? 1), 0)
}

/** The page's hand-ins on a set page: each item's count is the highest inside a part, summed over the parts. */
export function summedHandIns(steps: readonly QuestStep[]): QuestItemNeed[] {
  const perPart = new Map<string, Map<string, number>>()
  for (const s of steps) {
    const part = perPart.get(s.part ?? '') ?? new Map<string, number>()
    perPart.set(s.part ?? '', part)
    for (const g of s.gives ?? []) part.set(g.item, Math.max(part.get(g.item) ?? 0, g.count ?? 1))
  }
  const total = new Map<string, number>()
  for (const part of perPart.values()) for (const [item, count] of part) total.set(item, (total.get(item) ?? 0) + count)
  return [...total].map(([item, count]) => (count > 1 ? { item, count } : { item }))
}
