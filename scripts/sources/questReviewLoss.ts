/**
 * The quest pack before and after a change to the review's bar, its decide rules or the parser rules (QUEST_REVIEW.md
 * "THE BAR"): on every page whose final details changed, what the player loses. PURE; the CLI is
 * scripts/quest-review-loss.mts (`quest-review.sh loss`).
 *
 * LOST (the check fails): a step whose act no step, hand-in, say line or no-step fallback still carries; a step the
 * page ties a task, a spawn or the only working source to (questReviewNeeded.ts, when the page's wikitext is given),
 * however much of it the page still carries; a quest gate; a prereq; a hand-in the page no longer draws; a standing,
 * words to say or a danger mark the page no longer states; a faction hit that is neither on a step nor on the quest's
 * catalog line.
 * Words to say are compared without the joiner a reading writes between phrases ("what mail, then I am interested" is
 * "what mail; I am interested"); a step whose page line (its id) is still drawn with the same kind, items and words
 * is the same step even when its NPC is now written as our record names it (an accepted misspelling, questResolve.ts).
 * NOTED (the bar's MINOR, no failure): steps that went because the page still carries what they said (by why), faction
 * hits now only on the catalog line ("at some step"), optional marks and notes on steps that went, step ids gone (a
 * player's tick on one becomes an Old step).
 */
import type { QuestEntry } from '../../src/shared/types'
import type { QuestDetail, QuestDetailIndex, QuestStep } from '../../src/shared/quests/types'
import { giverName, sparseGives } from '../../src/shared/quests/questTemplate'
import { nameCore } from './questReviewText'
import { dangerShape } from './questWarnTriage'
import { neededWhy } from './questReviewNeeded'
import type { PageNeeds } from './questReviewNeeded'

export interface PageLoss {
  page: string
  lost: string[]
  noted: string[]
}

export interface LossReport {
  /** pages whose final details changed */
  changed: number
  /** steps that went, by why the page still carries what they said */
  kept: Record<string, number>
  /** what went that the player needs: none is a pass */
  lost: number
  /** step ids of the base gone from the head (ticks on them become Old steps) */
  idsGone: number
  pages: PageLoss[]
}

const k = (s: string | undefined): string => (s === undefined ? '' : nameCore(s))
const fk = (s: string): string => k(s).replace(/[^a-z0-9]/g, '')
const itemsOf = (s: QuestStep): string[] => [...new Set([...(s.gives ?? []), ...(s.needs ?? [])].map((n) => k(n.item)).concat((s.receives ?? []).map(k)))]
const isBare = (s: QuestStep): boolean => s.kind === 'other' && !s.npc && itemsOf(s).length === 0 && !s.say && !s.coin
/** Words to say as a key: normalized, the joiner `then` between phrases dropped. */
const sayKey = (say: string | undefined): string => k(say).split(' ').filter((w) => w !== 'then').join(' ')
const signature = (s: QuestStep, npc = true): string => [s.kind, npc ? k(s.npc) : '', itemsOf(s).sort().join(','), (s.gives ?? []).map((g) => `${k(g.item)}x${String(g.count ?? 1)}`).sort().join(','), sayKey(s.say), s.coin ?? ''].join('|')

/** What the head page still carries, for the base page's steps to be measured against. */
interface Carried {
  steps: QuestStep[]
  ids: Set<string>
  items: Set<string>
  npcs: Set<string>
  says: Set<string>
  /** the no-step fallback's hand-in items, when the head page has no step */
  fallback?: Set<string>
  giver: string
  /** what the page ties to a step beyond its words and items (questReviewNeeded.ts; no wikitext: nothing) */
  needs?: PageNeeds
}

function carriedBy(d: QuestDetail, q: QuestEntry | undefined, needs?: PageNeeds): Carried {
  const steps = (d.steps ?? []).filter((s) => !isBare(s))
  const giver = k(giverName(q?.giver))
  return {
    steps,
    ids: new Set((d.steps ?? []).map((s) => s.id)),
    items: new Set([...steps.flatMap(itemsOf), ...(d.handIns ?? []).map((n) => k(n.item))]),
    npcs: new Set([...steps.map((s) => k(s.npc)), ...(d.sayLines ?? []).map((l) => k(l.npc)), giver].filter((n) => n !== '')),
    says: new Set([...steps.map((s) => sayKey(s.say)), ...(d.sayLines ?? []).map((l) => sayKey(l.say))].filter((n) => n !== '')),
    fallback: steps.length === 0 ? new Set(sparseGives(q ?? {}, d).map((n) => k(n.item))) : undefined,
    giver,
    needs
  }
}

const onPage = (c: Carried, item: string): boolean => c.items.has(item) || (c.fallback?.has(item) ?? false)

function giveKept(s: QuestStep, c: Carried): string | undefined {
  const gives = (s.gives ?? []).map((g) => k(g.item))
  if (c.fallback) return k(s.npc) === c.giver && gives.every((g) => c.fallback?.has(g)) ? 'the no-step hand-in' : undefined
  return c.steps.some((x) => k(x.npc) === k(s.npc) && gives.every((g) => (x.gives ?? []).some((h) => k(h.item) === g))) ? 'a hand-in to the same NPC' : undefined
}

function sourceKept(s: QuestStep, c: Carried): string | undefined {
  const its = itemsOf(s)
  if (its.length > 0 && its.every((i) => onPage(c, i))) return 'a source of an item the page has (its card shows sources)'
  return s.kind === 'kill' && c.steps.some((x) => x.kind === 'kill' && k(x.npc) === k(s.npc)) ? 'the same kill' : undefined
}

const KEPT_BY: Partial<Record<QuestStep['kind'], (s: QuestStep, c: Carried) => string | undefined>> = {
  give: giveKept,
  talk: (s, c) => ((!s.npc || c.npcs.has(k(s.npc))) && (s.receives ?? []).every((x) => onPage(c, k(x))) ? 'a talk to a known NPC, nothing new yielded' : undefined),
  kill: sourceKept,
  loot: sourceKept,
  get: sourceKept,
  buy: sourceKept,
  craft: (s, c) => (c.ids.has(s.id) || c.steps.some((x) => x.kind === 'craft' && (x.receives ?? []).some((r) => (s.receives ?? []).some((y) => k(y) === k(r)))) ? 'the same combine' : undefined),
  travel: (s, c) => (!s.npc || c.npcs.has(k(s.npc)) ? 'a place (the NPC info shows it)' : undefined)
}

/** Why a base step that went is no loss, or undefined when what it says is gone from the page. */
function keptWhy(s: QuestStep, c: Carried): string | undefined {
  if (isBare(s)) return 'a bare line'
  if (s.say && !c.says.has(sayKey(s.say))) return undefined
  const byKind = KEPT_BY[s.kind]
  if (byKind) return byKind(s, c)
  return (!s.npc || c.npcs.has(k(s.npc))) && itemsOf(s).every((i) => onPage(c, i)) ? 'a plain line about what the page has' : undefined
}

const gateKey = (g: NonNullable<QuestStep['gate']>): string => `${g.standing.toLowerCase()} ${fk(g.faction ?? '')}`

/** The page-wide facts a player must still be told: standings, words to say, danger marks, quest gates. */
function factsOf(d: QuestDetail): Set<string> {
  const out = new Set<string>()
  for (const s of d.steps ?? []) {
    if (s.gate) out.add(`standing ${gateKey(s.gate)}`)
    if (s.say) out.add(`say "${sayKey(s.say)}"`)
    const shape = s.warn === undefined ? undefined : dangerShape(s.warn)
    if (shape !== undefined) out.add(`danger (${shape})`)
  }
  for (const l of d.sayLines ?? []) out.add(`say "${sayKey(l.say)}"`)
  for (const g of d.factionGates ?? []) out.add(`standing ${gateKey(g)}`)
  return out
}

const hitsOf = (d: QuestDetail): Set<string> => new Set((d.steps ?? []).flatMap((s) => (s.factions ?? []).filter((f) => f.from !== 'mob').map((f) => `${fk(f.faction)}${f.up ? '+' : '-'}`)))

const stepText = (s: QuestStep): string => `${s.kind}${s.npc ? ` ${s.npc}` : ''} [${itemsOf(s).join(', ')}]${s.say ? ` say "${s.say}"` : ''} ("${s.text.slice(0, 80)}")`

/** A step the page ties a task, a spawn or the only working source to, unless a head step with its NPC and kind is still drawn. */
function neededGone(s: QuestStep, c: Carried, npcs: readonly string[]): string | undefined {
  const why = neededWhy(s, c.needs, npcs)
  return why !== undefined && !c.steps.some((x) => x.kind === s.kind && k(x.npc) === k(s.npc)) ? why : undefined
}

/** Does the head still draw this step: the same signature, or the same page line (its id), kind, items and words with
 *  its NPC now written as our record names it? A bare line (no name, no item: left out of `steps`) by its id alone. */
function drawnBy(c: Carried): (s: QuestStep) => boolean {
  const head = new Set(c.steps.map((s) => signature(s)))
  const lines = new Set(c.steps.map((s) => `${s.id}|${signature(s, false)}`))
  return (s) => head.has(signature(s)) || lines.has(`${s.id}|${signature(s, false)}`) || (isBare(s) && c.ids.has(s.id))
}

function stepLosses(a: QuestDetail, c: Carried, out: PageLoss, kept: Record<string, number>): void {
  const drawn = drawnBy(c)
  const npcs = [...new Set([...(a.steps ?? []), ...c.steps].flatMap((s) => (s.npc ? [s.npc] : [])))]
  for (const s of a.steps ?? []) {
    if (drawn(s)) continue
    const need = neededGone(s, c, npcs)
    const why = need === undefined ? keptWhy(s, c) : undefined
    if (need !== undefined) out.lost.push(`a step the page needs (${need}): ${stepText(s)}`)
    else if (why === undefined) out.lost.push(`a step: ${stepText(s)}`)
    else kept[why] = (kept[why] ?? 0) + 1
    if (why !== undefined && s.optional) out.noted.push(`an optional step went: "${s.text.slice(0, 60)}"`)
    if (why !== undefined && s.note) out.noted.push(`a note went with its step: "${s.note.slice(0, 80)}"`)
  }
}

/** One changed page as both sides read it. */
interface Pair {
  a: QuestDetail
  b: QuestDetail
  c: Carried
  q: QuestEntry | undefined
}

function itemLosses({ a, b, c }: Pair, out: PageLoss): void {
  for (const p of a.prereqQuests ?? []) if (!(b.prereqQuests ?? []).includes(p)) out.lost.push(`a prereq: ${p}`)
  const handed = (item: string): boolean => onPage(c, item) || c.steps.some((s) => (s.gives ?? []).some((g) => k(g.item) === item))
  for (const n of a.handIns ?? []) if (!handed(k(n.item))) out.lost.push(`a hand-in: ${n.item}`)
}

function factLosses({ a, b, q }: Pair, out: PageLoss): void {
  const facts = factsOf(b)
  for (const f of factsOf(a)) if (!facts.has(f)) out.lost.push(`a fact: ${f}`)
  const hits = hitsOf(b)
  const catalog = new Set((q?.factions ?? []).map((f) => fk(f.name)))
  for (const h of [...hitsOf(a)].filter((x) => !hits.has(x))) {
    if (catalog.has(h.slice(0, -1))) out.noted.push(`a faction hit now only on the catalog line: ${h}`)
    else out.lost.push(`a faction hit: ${h}`)
  }
}

const same = (a: QuestDetail, b: QuestDetail): boolean => JSON.stringify(a) === JSON.stringify(b)

/** Every page whose final details differ between `base` and `head`, measured against the head catalog's quests.
 *  `needsOf` (the page's wikitext read by questReviewNeeded.ts): absent, no step counts as one the page needs. */
export function questLoss(base: QuestDetailIndex, head: QuestDetailIndex, quests: ReadonlyMap<string, QuestEntry>, needsOf?: (page: string, d: QuestDetail) => PageNeeds | undefined): LossReport {
  const report: LossReport = { changed: 0, kept: {}, lost: 0, idsGone: 0, pages: [] }
  for (const page of Object.keys(base).sort()) {
    const a = base[page]
    const b = head[page] ?? {}
    if (same(a, b)) continue
    report.changed++
    const q = quests.get(page)
    const c = carriedBy(b, q, needsOf?.(page, a))
    const out: PageLoss = { page, lost: [], noted: [] }
    stepLosses(a, c, out, report.kept)
    itemLosses({ a, b, c, q }, out)
    factLosses({ a, b, c, q }, out)
    report.idsGone += (a.steps ?? []).filter((s) => !c.ids.has(s.id)).length
    report.lost += out.lost.length
    if (out.lost.length > 0 || out.noted.length > 0) report.pages.push(out)
  }
  return report
}
