/**
 * A reading against the rule-read `QuestDetail`, field by field (plan Q4 revised, D10, D18).
 * Text-only differences do not count (`text`, `part`, casing, the leading article); order counts
 * only between steps both sides have. Each difference is ADDITIVE (the reading has a step,
 * hand-in, gate, prereq, count or NPC the rules lack, or drops a rule step that carried no fact)
 * or CONTRADICTING (a different NPC, item, count or order, or the reading drops something the
 * rules state). Only a contradiction goes to the Sonnet judge. An absent field is no claim.
 * A misspelling claim (`spellings`) the rules lack is additive; one the rules read as another record
 * contradicts; a rule-found spelling the reading leaves out is no claim.
 * Also `rulesHash`, the key that sends a page back for review when the parser changes (D11). PURE.
 */
import { createHash } from 'node:crypto'
import type { QuestDetail, QuestFactionGate, QuestItemNeed, QuestSpelling, QuestStep } from '../../src/shared/quests/types'
import type { ReaderStep, ReadingFields } from './questReviewSchema'
import { zoneEntryFromCatalog } from '../../src/shared/zones'
import { nameCore } from './questReviewText'

export type DiffField = 'steps' | 'handIns' | 'factionGates' | 'prereqQuests' | 'giverLoc' | 'sayLines' | 'spellings'

export interface Difference {
  field: DiffField
  change: 'missing' | 'extra' | 'different' | 'order'
  additive: boolean
  what: string
}

export interface Comparison {
  differences: Difference[]
  /** reading step index -> the rule step it is the same step as */
  pairs: Map<number, number>
}

type Step = ReaderStep | QuestStep
type Out = Difference[]
interface Where {
  field: DiffField
  label: string
}

const k = (s: string | undefined): string => (s === undefined ? '' : nameCore(s))
/** A faction's key: spaces and punctuation ignored, so the pack's spelling (`Temple of Solusek Ro`,
 *  questResolve.ts) meets a reading's run-together one (`TempleofSolusekRo`). */
const fk = (s: string | undefined): string => k(s).replace(/[^a-z0-9]/g, '')
const add = (out: Out, d: Difference): void => {
  out.push(d)
}

export function describeDiff(d: Difference): string {
  return `${d.additive ? 'adds' : 'CONTRADICTS'} ${d.field}: ${d.what}`
}

// ---- named lists ------------------------------------------------------------------------------

function needMap(list: readonly QuestItemNeed[]): Map<string, { item: string; count?: number }> {
  const m = new Map<string, { item: string; count?: number }>()
  for (const n of list) {
    const prev = m.get(k(n.item))
    const count = prev ? (prev.count ?? 1) + (n.count ?? 1) : n.count
    m.set(k(n.item), count === undefined ? { item: n.item } : { item: n.item, count })
  }
  return m
}

/** Item lists with counts (`handIns`, a step's `gives` / `needs`). */
function compareNeeds(at: Where, read: readonly QuestItemNeed[], rules: readonly QuestItemNeed[], out: Out): void {
  const { field, label } = at
  const a = needMap(read)
  const b = needMap(rules)
  for (const [key, n] of a) {
    const r = b.get(key)
    if (!r) add(out, { field, change: 'extra', additive: true, what: `${label}${n.item}${n.count ? ` x${String(n.count)}` : ''} the rules lack` })
    else if (n.count !== r.count) {
      const additive = r.count === undefined
      add(out, { field, change: 'different', additive, what: `${label}${n.item}: count ${String(n.count ?? 'unstated')} against the rules' ${String(r.count ?? 'unstated')}` })
    }
  }
  for (const [key, r] of b) if (!a.has(key)) add(out, { field, change: 'missing', additive: false, what: `${label}drops ${r.item}` })
}

function compareNames(at: Where, read: readonly string[], rules: readonly string[], out: Out): void {
  const { field, label } = at
  const a = new Map(read.map((n) => [k(n), n]))
  const b = new Map(rules.map((n) => [k(n), n]))
  for (const [key, n] of a) if (!b.has(key)) add(out, { field, change: 'extra', additive: true, what: `${label}${n} the rules lack` })
  for (const [key, n] of b) if (!a.has(key)) add(out, { field, change: 'missing', additive: false, what: `${label}drops ${n}` })
}

const gateText = (g: QuestFactionGate): string => `${g.standing}${g.faction ? ` with ${g.faction}` : ''}`
/** A gate as compareValue sees it: the faction by its key, so a spelling alone is no difference. */
const gateKey = (g: QuestFactionGate): string => `${g.standing}${g.faction ? ` with ${fk(g.faction)}` : ''}`

function compareGates(read: readonly QuestFactionGate[], rules: readonly QuestFactionGate[], out: Out): void {
  const a = new Map(read.map((g) => [fk(g.faction), g]))
  const b = new Map(rules.map((g) => [fk(g.faction), g]))
  for (const [key, g] of a) {
    const r = b.get(key)
    if (!r) add(out, { field: 'factionGates', change: 'extra', additive: true, what: `gate ${gateText(g)} the rules lack` })
    else if (g.standing.toLowerCase() !== r.standing.toLowerCase()) add(out, { field: 'factionGates', change: 'different', additive: false, what: `gate ${gateText(g)} against the rules' ${gateText(r)}` })
  }
  for (const [key, r] of b) if (!a.has(key)) add(out, { field: 'factionGates', change: 'missing', additive: false, what: `drops gate ${gateText(r)}` })
}

/** Misspelling claims, by kind and the page's spelling: the rules' (questResolve.ts spelling step) against the reading's. */
function compareSpellings(read: readonly QuestSpelling[], rules: readonly QuestSpelling[], out: Out): void {
  const key = (x: QuestSpelling): string => `${x.kind}|${k(x.page)}`
  const b = new Map(rules.map((x) => [key(x), x]))
  for (const x of read) {
    const r = b.get(key(x))
    if (!r) add(out, { field: 'spellings', change: 'extra', additive: true, what: `${x.kind} "${x.page}" is a misspelling of ${x.means}, which the rules lack` })
    else if (k(r.means) !== k(x.means)) add(out, { field: 'spellings', change: 'different', additive: false, what: `${x.kind} "${x.page}" means ${x.means} against the rules' ${r.means}` })
  }
}

function compareLoc(read: ReadingFields['giverLoc'], rules: QuestDetail['giverLoc'], out: Out): void {
  if (!read) return
  if (!rules) add(out, { field: 'giverLoc', change: 'extra', additive: true, what: `giver at ${String(read.y)}, ${String(read.x)} the rules lack` })
  else if (Math.abs(read.y - rules.y) > 1 || Math.abs(read.x - rules.x) > 1) add(out, { field: 'giverLoc', change: 'different', additive: false, what: `giver at ${String(read.y)}, ${String(read.x)} against the rules' ${String(rules.y)}, ${String(rules.x)}` })
}

// ---- steps ------------------------------------------------------------------------------------

function itemsOf(s: Step): string[] {
  return [...new Set([...(s.gives ?? []), ...(s.needs ?? [])].map((n) => k(n.item)).concat((s.receives ?? []).map(k)))].sort()
}

const signature = (s: Step): string => `${s.kind}|${k(s.npc)}|${itemsOf(s).join(',')}`

/** A step that states nothing but its text: dropping it loses no fact. */
export function isBareStep(s: Step): boolean {
  return s.kind === 'other' && !s.npc && itemsOf(s).length === 0 && !s.gate && !s.say && !s.coin && !s.warn && pageFactions(s).length === 0
}

type StepFaction = NonNullable<ReaderStep['factions']>[number]

/** The changes a step states from the page: a kill's hits from our mob data (`from: 'mob'`) are no reading of the page. */
export function pageFactions(s: Step): StepFaction[] {
  return (s.factions ?? []).filter((f) => !('from' in f) || f.from !== 'mob')
}

const hitText = (f: StepFaction): string => `${f.faction} ${f.up ? 'up' : 'down'}${f.amount === undefined ? '' : ` ${String(f.amount)}`}`

/**
 * A paired step's faction changes (plan D20). A reading that states none makes no claim. One it
 * states that the rules lack, or an amount the rules leave unstated, is additive; the other
 * direction or another amount, or a rule change it leaves out while stating others, contradicts.
 */
function compareFactions(label: string, s: Step, r: Step, out: Out): void {
  const read = pageFactions(s)
  if (read.length === 0) return
  const rules = new Map(pageFactions(r).map((f) => [fk(f.faction), f]))
  for (const f of read) {
    const g = rules.get(fk(f.faction))
    if (!g) add(out, { field: 'steps', change: 'extra', additive: true, what: `${label}faction ${hitText(f)} the rules lack` })
    else if (f.up !== g.up || (f.amount !== undefined && g.amount !== undefined && f.amount !== g.amount)) add(out, { field: 'steps', change: 'different', additive: false, what: `${label}faction ${hitText(f)} against the rules' ${hitText(g)}` })
    else if (f.amount !== undefined && g.amount === undefined) add(out, { field: 'steps', change: 'different', additive: true, what: `${label}faction ${hitText(f)}: an amount the rules lack` })
  }
  const stated = new Set(read.map((f) => fk(f.faction)))
  for (const [key, g] of rules) if (!stated.has(key)) add(out, { field: 'steps', change: 'missing', additive: false, what: `${label}drops faction ${hitText(g)}` })
}

function stepLabel(s: Step): string {
  const items = [...(s.gives ?? []), ...(s.needs ?? [])].map((n) => n.item).concat(s.receives ?? [])
  return `${s.kind}${s.npc ? ` ${s.npc}` : ''}${items.length > 0 ? ` [${items.join(', ')}]` : ''} ("${s.text.slice(0, 60)}")`
}

function loosely(a: Step, b: Step): boolean {
  if (k(a.npc) !== '' && k(a.npc) === k(b.npc)) return true
  const items = new Set(itemsOf(b))
  return itemsOf(a).some((i) => items.has(i))
}

/** How alike two steps are that share an NPC or an item: the NPC first, then what is handed over. */
function likeness(a: Step, b: Step): number {
  if (!loosely(a, b)) return 0
  const items = new Set(itemsOf(b))
  const gives = new Set((b.gives ?? []).map((n) => k(n.item)))
  const sameNpc = k(a.npc) !== '' && k(a.npc) === k(b.npc)
  return (sameNpc ? 4 : 0) + 2 * (a.gives ?? []).filter((n) => gives.has(k(n.item))).length + itemsOf(a).filter((i) => items.has(i)).length + (a.kind === b.kind ? 1 : 0)
}

/** Same signature first, in page order; then the most alike pairs of what is left. */
function pairSteps(read: readonly Step[], rules: readonly Step[]): Map<number, number> {
  const pairs = new Map<number, number>()
  const used = new Set<number>()
  read.forEach((s, i) => {
    const j = rules.findIndex((r, n) => !used.has(n) && signature(s) === signature(r))
    if (j < 0) return
    pairs.set(i, j)
    used.add(j)
  })
  const cands: [number, number, number][] = []
  read.forEach((s, i) => {
    if (!pairs.has(i)) rules.forEach((r, j) => (used.has(j) ? undefined : cands.push([likeness(s, r), i, j])))
  })
  for (const [score, i, j] of cands.sort((x, y) => y[0] - x[0] || Math.abs(x[1] - x[2]) - Math.abs(y[1] - y[2]))) {
    if (score === 0 || pairs.has(i) || used.has(j)) continue
    pairs.set(i, j)
    used.add(j)
  }
  return pairs
}

/** One optional value of a paired step: added, changed or dropped. */
function compareValue(label: string, read: string | undefined, rules: string | undefined, out: Out): void {
  if (k(read) === k(rules)) return
  const change = rules === undefined ? 'extra' : read === undefined ? 'missing' : 'different'
  add(out, { field: 'steps', change, additive: rules === undefined, what: `${label}${read ?? '(none)'} against the rules' ${rules ?? '(none)'}` })
}

const LOOSE_KINDS = new Set(['get', 'other'])

/** A zone as the zone table names it, any spelling it knows (`East Karana` is `Eastern Plains of Karana`): the pack folds step zones so (questResolve.ts). */
const zoneName = (z: string): string => k(zoneEntryFromCatalog(z)?.name ?? z)

/** A zone counts only when both sides state one and neither name holds the other ("Freeport" / "East Freeport"), by the zone table's names. */
function zonesDiffer(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false
  const [x, y] = [zoneName(a), zoneName(b)]
  return !x.includes(y) && !y.includes(x)
}

function compareStepItems(label: string, s: Step, r: Step, out: Out): void {
  compareNeeds({ field: 'steps', label: `${label}gives ` }, s.gives ?? [], r.gives ?? [], out)
  compareNeeds({ field: 'steps', label: `${label}needs ` }, s.needs ?? [], r.needs ?? [], out)
  compareNames({ field: 'steps', label: `${label}receives ` }, s.receives ?? [], r.receives ?? [], out)
}

/** A paired step's gate: the faction by its key, so a spelling alone is no difference. */
function compareGate(label: string, s: Step, r: Step, out: Out): void {
  if ((s.gate ? gateKey(s.gate) : undefined)?.toLowerCase() === (r.gate ? gateKey(r.gate) : undefined)?.toLowerCase()) return
  compareValue(`${label}gate `, s.gate ? gateText(s.gate) : undefined, r.gate ? gateText(r.gate) : undefined, out)
}

/** A danger's words are text: only a warn the rules lack counts (additive); a rule step's `note` is a warn the triage moved. */
function compareWarn(label: string, s: Step, r: Step, out: Out): void {
  if (s.warn === undefined || r.warn !== undefined || ('note' in r && r.note !== undefined)) return
  add(out, { field: 'steps', change: 'extra', additive: true, what: `${label}warn "${s.warn}" the rules lack` })
}

function comparePair(s: Step, r: Step, out: Out): void {
  const label = `step "${r.text.slice(0, 50)}": `
  if (s.kind !== r.kind) add(out, { field: 'steps', change: 'different', additive: LOOSE_KINDS.has(r.kind), what: `${label}kind ${s.kind} against the rules' ${r.kind}` })
  compareValue(`${label}npc `, s.npc, r.npc, out)
  compareGate(label, s, r, out)
  compareValue(`${label}say `, s.say, r.say, out)
  compareValue(`${label}coin `, s.coin, r.coin, out)
  compareStepItems(label, s, r, out)
  if (zonesDiffer(s.zone, r.zone)) compareValue(`${label}zone `, s.zone, r.zone, out)
  compareFactions(label, s, r, out)
  compareWarn(label, s, r, out)
  const opt = s.optional === true
  if (opt !== (r.optional === true)) add(out, { field: 'steps', change: 'different', additive: opt, what: `${label}optional ${String(opt)}` })
}

function compareSteps(read: readonly Step[], rules: readonly Step[], out: Out): Map<number, number> {
  const pairs = pairSteps(read, rules)
  const paired = new Set(pairs.values())
  read.forEach((s, i) => {
    const j = pairs.get(i)
    if (j === undefined) add(out, { field: 'steps', change: 'extra', additive: true, what: `a step the rules lack: ${stepLabel(s)}` })
    else comparePair(s, rules[j], out)
  })
  rules.forEach((r, j) => {
    if (!paired.has(j)) add(out, { field: 'steps', change: 'missing', additive: isBareStep(r), what: `drops the rule step ${stepLabel(r)}` })
  })
  const order = [...pairs.entries()].sort((a, b) => a[0] - b[0]).map(([, j]) => j)
  if (order.some((j, n) => n > 0 && j < order[n - 1])) add(out, { field: 'steps', change: 'order', additive: false, what: 'the steps both sides have stand in a different order' })
  return pairs
}

/** Every real difference between a reading and the rules; none means the reading agrees. */
export function compareReading(f: ReadingFields, rules: QuestDetail): Comparison {
  const out: Out = []
  const pairs = f.steps ? compareSteps(f.steps, rules.steps ?? [], out) : new Map<number, number>()
  if (f.handIns) compareNeeds({ field: 'handIns', label: 'hand-in ' }, f.handIns, rules.handIns ?? [], out)
  if (f.factionGates) compareGates(f.factionGates, rules.factionGates ?? [], out)
  if (f.prereqQuests) compareNames({ field: 'prereqQuests', label: 'prereq ' }, f.prereqQuests, rules.prereqQuests ?? [], out)
  compareLoc(f.giverLoc, rules.giverLoc, out)
  if (f.sayLines) compareNames({ field: 'sayLines', label: 'say ' }, f.sayLines.map((l) => l.say), (rules.sayLines ?? []).map((l) => l.say), out)
  if (f.spellings) compareSpellings(f.spellings, rules.spellings ?? [], out)
  return { differences: out, pairs }
}

export const allAdditive = (c: Comparison): boolean => c.differences.every((d) => d.additive)

/** The fields a difference touches: an override holds only these (D10). */
export function differingFields(c: Comparison): DiffField[] {
  return [...new Set(c.differences.map((d) => d.field))]
}

// ---- the rules' key ---------------------------------------------------------------------------

function stable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stable)
  if (typeof v !== 'object' || v === null) return v
  const rec = v as Record<string, unknown>
  return Object.fromEntries(Object.keys(rec).sort().map((key) => [key, stable(rec[key])]))
}

/**
 * A short stable hash of what the rules READ from the page: sorted keys, and none of the derived
 * or volatile fields (`pageId`, `pageRev`, `reviewRev`, `wikiDeleted`, a step's `id` and `order`), so a change to
 * how the files store the detail does not send every page back for review. Changing this
 * definition: run `quest-review.sh rehash` once (it re-stamps the store with no model).
 */
export function rulesHash(detail: QuestDetail): string {
  // `wikiDeleted` (the wiki's {{Delete}} tag) is no reading of the quest: outside it like `pageRev`, so adding it moved no hash.
  // `spellings` (build time, questResolve.ts's spelling step) is how the rules resolve names in our data, like an
  // item's `page`, not a reading of the page: outside it too, so adding it moved no stored hash (2026-12-05).
  const { pageRev: _p, reviewRev: _r, pageId: _i, wikiDeleted: _d, spellings: _sp, steps, ...rest } = detail
  // A step's `factions` and `warn` are settled on the final steps whoever read them (questStepFacts.ts),
  // so they never make an override stale: outside the hash (2026-12-02; the hash of every page without them is unchanged).
  // A step's `note` is a `warn` the triage moved (questWarnTriage.ts): outside it the same way.
  // A step's `role` (an AI reading's action / advice label, 2026-12-03) is no reading of the rules: outside
  // it too. No rule-read step states one, so leaving it out moved no stored hash (no `rehash`).
  const read = steps ? { ...rest, steps: steps.map(({ id: _id, order: _o, factions: _f, warn: _w, note: _n, role: _ro, ...s }) => s) } : rest
  return createHash('sha1').update(JSON.stringify(stable(read))).digest('hex').slice(0, 12)
}

export function sortedJson(v: unknown): string {
  return JSON.stringify(stable(v), null, 2)
}
