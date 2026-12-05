/**
 * Need signals (plan D18): deterministic reasons to think the rules misread a quest page. Only a
 * page with at least one is sent to a reader subagent; a page with none gets a `rules` stamp and
 * no model reads it (except the few audit pages). Each signal is named in the work file so the
 * reader knows where to look. PURE.
 *
 *   proseSteps          a rule step with only text: no NPC, item, gate, say or coin
 *   uncoveredHandIn     a hand / give / turn in / return / receive sentence naming a linked item
 *                       that no step, hand-in or reward carries
 *   unaccountedItems    a catalog `requiredItems` entry no step and no hand-in accounts for, that
 *                       is no recipe ingredient of an item the quest names and that the page names
 *                       outside its Reward / Related Items sections
 *   walkthroughNoSteps  a Walkthrough section, no steps read, AND the tab's fallback (the hand-ins
 *                       alone) would be incomplete: an action sentence names an NPC other than
 *                       the giver, more than one hand-in sentence, required items the hand-ins do
 *                       not cover, a coin cost, or no hand-ins and no required items but an action
 *                       on a link
 *   stepsPartial        the rules say their steps are partial
 *   unsolved            the page carries `{{Unsolved}}`
 *   factionWordNoGate   a standing word in a faction sentence, and no gate read
 *   getNeverHandedIn    a get / needs step whose item no step hands in or combines, that is no
 *                       reward and no recipe ingredient of an item the quest names (the hand-in
 *                       step is missing: five real fixes in the trial of 2026-12-02)
 *   factionHitNoStep    the catalog states faction changes, the quest has two or more give / kill
 *                       steps, and no step carries one from the page (questStepFacts.ts tied none)
 *   pageChanged         new or changed (owner, 2026-12-05): no stored review, or the wiki revision
 *                       moved since the stored one (AI review, agree or rules stamp). From the store,
 *                       not the page: `sortPages` adds it (`pageChangedWhy`). An owner or log
 *                       override keeps its own re-check path and never takes it.
 */
import type { QuestEntry } from '../../src/shared/types'
import type { QuestDetail } from '../../src/shared/quests/types'
import type { QuestNames } from './questNames'
import { linkTargets } from './questPage'
import type { WikiSection } from './questPage'
import { isBareStep, pageFactions } from './questReviewCompare'
import { cleanWikitext, pageSections } from './questReviewTrim'
import type { PageSections } from './questReviewTrim'
import { nameCore, normText, onPage, pageHaystack } from './questReviewText'
import { isHandOrLog } from './questReviewStore'
import type { QuestReview } from './questReviewStore'

export const SIGNALS = ['proseSteps', 'uncoveredHandIn', 'unaccountedItems', 'walkthroughNoSteps', 'stepsPartial', 'unsolved', 'factionWordNoGate', 'getNeverHandedIn', 'factionHitNoStep', 'pageChanged'] as const
export type NeedSignal = (typeof SIGNALS)[number]

export interface SignalInput {
  catalog: QuestEntry
  rules: QuestDetail
  wikitext: string
  names: QuestNames
  /** the ingredients of an item's recipes (items.json): such an item is no hand-in of its own */
  ingredientsOf?: (name: string) => readonly string[]
}

export interface SignalResult {
  signals: NeedSignal[]
  /** a signal's evidence is in a Notes section: the reader gets that section too */
  inNotes: boolean
  /** one line per finding, for the reader and the report */
  why: string[]
}

const HANDIN_RE = /\b(?:hand(?:s|ed)?|give[sn]?|gave|turn(?:s|ed)?\s+in|returns?|receive[sd]?)\b/i
const ACTION_RE = /\b(?:hand(?:s|ed)?|give[sn]?|gave|turn(?:s|ed)?\s+in|returns?|receive[sd]?|kill(?:s|ed)?|slay|loot(?:s|ed)?|combine[sd]?)\b/i
const COIN_RE = /\b\d+\s*(?:platinum|gold|silver|copper|pp|gp|sp|cp)\b/i
const STANDING_RE =/\b(?:ally|warmly|kindly|amiable|indifferent|apprehensive|dubious|threatening|scowls?)\b/i
const FACTION_CONTEXT_RE = /\bfaction|\bstanding|\bcon(?:sider)?s?\b|\bat least\b|\bor (?:better|higher)\b|\bregards? you\b/i
const FACTION_HIT_RE = /faction(?: standings?)? (?:with|for) .*(?:better|worse|adjusted)/i

/** Lines and sentences; a full stop inside a link (`[[L.S. Pouch]]`) ends nothing. */
const KEEP = String.fromCharCode(0xe000)

function sentences(text: string): string[] {
  const safe = cleanWikitext(text).replace(/\[\[[^\]]*\]\]/g, (m) => m.replace(/([.!?])\s/g, `$1${KEEP}`))
  return safe
    .split(/\n+|(?<=[.!?])\s+(?=[A-Z[*'])/)
    .map((s) => s.split(KEEP).join(' ').trim())
    .filter(Boolean)
}

function coveredItems(inp: SignalInput): Set<string> {
  const steps = inp.rules.steps ?? []
  const names = [
    ...steps.flatMap((s) => [...(s.gives ?? []), ...(s.needs ?? [])].map((n) => n.item)),
    ...steps.flatMap((s) => s.receives ?? []),
    ...(inp.rules.handIns ?? []).map((h) => h.item),
    ...(inp.catalog.rewards ?? []).map((r) => r.name)
  ]
  return new Set(names.flatMap((n) => [nameCore(n), nameCore(inp.names.redirect(n))]))
}

function itemLinks(sentence: string, names: QuestNames): string[] {
  return linkTargets(sentence).filter((t) => names.isItem(t) || !(names.isNpc(t) || names.isZone(t) || names.isQuest(t) || names.isFaction(t) || names.isOther(t)))
}

/** Hand-in sentences none of whose linked items the rules carry. */
function uncoveredHandIns(sections: readonly WikiSection[], inp: SignalInput): string[] {
  const covered = coveredItems(inp)
  const out: string[] = []
  for (const sec of sections) {
    for (const s of sentences(sec.text)) {
      if (!HANDIN_RE.test(s) || FACTION_HIT_RE.test(s)) continue
      const items = itemLinks(s, inp.names)
      if (items.length > 0 && !items.some((i) => covered.has(nameCore(i)) || covered.has(nameCore(inp.names.redirect(i))))) out.push(items.join(', '))
    }
  }
  return out
}

function factionSentences(sections: readonly WikiSection[]): string[] {
  return sections.flatMap((sec) => sentences(sec.text)).filter((s) => STANDING_RE.test(s) && FACTION_CONTEXT_RE.test(s) && !FACTION_HIT_RE.test(s))
}

function hasGate(d: QuestDetail): boolean {
  return (d.factionGates ?? []).length > 0 || (d.steps ?? []).some((s) => s.gate !== undefined)
}

function unaccounted(inp: SignalInput, bodyHay: string): string[] {
  const steps = inp.rules.steps ?? []
  const stepItems = [...steps.flatMap((s) => [...(s.gives ?? []), ...(s.needs ?? [])].map((n) => n.item)), ...steps.flatMap((s) => s.receives ?? [])]
  const held = new Set([...stepItems, ...(inp.rules.handIns ?? []).map((h) => h.item)].map(nameCore))
  const required = inp.catalog.requiredItems ?? []
  const named = [...required, ...(inp.catalog.rewards ?? []).map((r) => r.name), ...stepItems]
  const ingredients = new Set(named.flatMap((n) => inp.ingredientsOf?.(n) ?? []).map(nameCore))
  return required.filter((i) => !held.has(nameCore(i)) && !ingredients.has(nameCore(i)) && onPage(bodyHay, i))
}

/** Why the hand-ins alone (what the tab shows for a page with no steps) would be incomplete, or undefined. */
function fallbackGap(sections: readonly WikiSection[], inp: SignalInput, missing: readonly string[]): string | undefined {
  const giver = nameCore(inp.catalog.giver ?? '')
  const said = sections.flatMap((sec) => sentences(sec.text)).filter((s) => !FACTION_HIT_RE.test(s))
  const otherNpc = said.find((s) => ACTION_RE.test(s) && linkTargets(s).some((t) => inp.names.isNpc(t) && nameCore(t) !== giver))
  if (otherNpc) return `an action names an NPC other than the giver: "${otherNpc.slice(0, 80)}"`
  const handIns = new Set(said.filter((s) => HANDIN_RE.test(s) && linkTargets(s).length > 0).map(normText))
  if (handIns.size > 1) return `${String(handIns.size)} hand-in sentences`
  if (missing.length > 0) return 'required items the hand-ins do not cover'
  if (inp.catalog.coin !== undefined || said.some((s) => COIN_RE.test(s) && itemLinks(s, inp.names).length > 0)) return 'a coin cost the hand-ins do not carry'
  if ((inp.rules.handIns ?? []).length > 0 || (inp.catalog.requiredItems ?? []).length > 0) return undefined
  const act = said.find((s) => ACTION_RE.test(s) && linkTargets(s).some((t) => inp.names.isNpc(t) || itemLinks(s, inp.names).includes(t)))
  return act ? `no hand-ins or required items, and an action: "${act.slice(0, 80)}"` : undefined
}

/** For a page with a walkthrough and no steps read: what the hand-ins alone would miss. */
function noStepsGap(scan: PageSections, inp: SignalInput, missing: readonly string[]): string | undefined {
  if (!scan.hasWalkthrough || (inp.rules.steps ?? []).length > 0) return undefined
  return fallbackGap([{ heading: '', text: scan.lead }, ...scan.body], inp, missing)
}

/** Items a get / needs step sends the player for that no step hands in or combines. */
export function neverHandedIn(inp: Pick<SignalInput, 'catalog' | 'rules' | 'ingredientsOf'>): string[] {
  const steps = inp.rules.steps ?? []
  const wanted = steps.flatMap((s) => [...(s.needs ?? []).map((n) => n.item), ...(s.kind === 'get' && !s.needs ? (s.receives ?? []) : [])])
  if (wanted.length === 0) return []
  const crafts = steps.filter((s) => s.kind === 'craft').flatMap((s) => [...(s.gives ?? []), ...(s.needs ?? [])].map((n) => n.item))
  const named = [...(inp.catalog.requiredItems ?? []), ...(inp.catalog.rewards ?? []).map((r) => r.name), ...steps.flatMap((s) => [...(s.gives ?? []), ...(s.needs ?? [])].map((n) => n.item).concat(s.receives ?? []))]
  const used = new Set([...steps.flatMap((s) => (s.gives ?? []).map((n) => n.item)), ...crafts, ...(inp.catalog.rewards ?? []).map((r) => r.name), ...named.flatMap((n) => inp.ingredientsOf?.(n) ?? [])].map(nameCore))
  return [...new Set(wanted.filter((i) => !used.has(nameCore(i))))]
}

/** The catalog states changes, two or more give / kill steps, and none carries one from the page. */
export function factionHitNoStep(inp: Pick<SignalInput, 'catalog' | 'rules'>): boolean {
  const steps = inp.rules.steps ?? []
  if ((inp.catalog.factions ?? []).length === 0) return false
  if (steps.filter((s) => s.kind === 'give' || s.kind === 'kill').length < 2) return false
  return !steps.some((s) => pageFactions(s).length > 0)
}

/** The two signals of 2026-12-02 (D20, D26), as [signal, why]. */
function stepFactSignals(inp: SignalInput): [NeedSignal, string][] {
  const out: [NeedSignal, string][] = []
  const unused = neverHandedIn(inp)
  if (unused.length > 0) out.push(['getNeverHandedIn', `a step sends the player for ${unused.slice(0, 5).join(', ')}, which no step hands in or combines`])
  if (factionHitNoStep(inp)) out.push(['factionHitNoStep', `the page states faction changes (${(inp.catalog.factions ?? []).slice(0, 4).map((h) => h.name).join(', ')}) that no step carries`])
  return out
}

/** New or changed (owner, 2026-12-05): why the page goes to a reader whatever the page shows, or undefined. */
export function pageChangedWhy(review: QuestReview | null, rev: number): string | undefined {
  if (!review) return 'no stored review (a new page)'
  if (isHandOrLog(review) || review.pageRev === rev) return undefined
  return `the wiki revision moved from ${String(review.pageRev)} to ${String(rev)} since the stored review`
}

export function needSignals(inp: SignalInput): SignalResult {
  const scan = pageSections(inp.wikitext)
  const lead: WikiSection = { heading: '', text: `${scan.infobox}\n${scan.lead}` }
  const out: SignalResult = { signals: [], inNotes: false, why: [] }
  const hit = (s: NeedSignal, why: string): void => {
    if (!out.signals.includes(s)) out.signals.push(s)
    out.why.push(`${s}: ${why}`)
  }
  const steps = inp.rules.steps ?? []
  const bare = steps.filter(isBareStep)
  if (bare.length > 0) hit('proseSteps', `${String(bare.length)} rule step(s) with only text, e.g. "${bare[0].text.slice(0, 80)}"`)
  const handIns = uncoveredHandIns([lead, ...scan.body], inp)
  const noteHandIns = uncoveredHandIns(scan.notes, inp)
  for (const h of [...handIns, ...noteHandIns].slice(0, 5)) hit('uncoveredHandIn', `a hand-in sentence names ${h}, which no step or hand-in carries`)
  const missing = unaccounted(inp, pageHaystack([lead, ...scan.body, ...scan.notes].map((s) => s.text).join(' ')))
  if (missing.length > 0) hit('unaccountedItems', `required items no step or hand-in accounts for: ${missing.slice(0, 8).join(', ')}`)
  const gap = noStepsGap(scan, inp, missing)
  if (gap !== undefined) hit('walkthroughNoSteps', `no steps read and the hand-ins alone would be incomplete: ${gap}`)
  if ((inp.rules as { stepsPartial?: boolean }).stepsPartial === true) hit('stepsPartial', 'the rules marked their steps partial')
  if (inp.rules.unsolved === true) hit('unsolved', 'the page carries {{Unsolved}}')
  const faction = hasGate(inp.rules) ? [] : factionSentences([lead, ...scan.body, ...scan.notes])
  if (faction.length > 0) hit('factionWordNoGate', `a standing in a faction sentence and no gate read: "${faction[0].slice(0, 100)}"`)
  for (const [s, why] of stepFactSignals(inp)) hit(s, why)
  out.inNotes = noteHandIns.length > 0 || (faction.length > 0 && factionSentences(scan.notes).length > 0)
  return out
}
