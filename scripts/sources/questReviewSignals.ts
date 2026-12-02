/**
 * Need signals (plan D18): deterministic reasons to think the rules misread a quest page. Only a
 * page with at least one is sent to a reader subagent; a page with none gets a `rules` stamp and
 * no model reads it (except the few audit pages). Each signal is named in the work file so the
 * reader knows where to look. PURE.
 *
 *   proseSteps          a rule step with only text: no NPC, item, gate, say or coin
 *   uncoveredHandIn     a hand / give / turn in / return / receive sentence naming a linked item
 *                       that no step, hand-in or reward carries
 *   unaccountedItems    a catalog `requiredItems` entry no step and no hand-in accounts for
 *   walkthroughNoSteps  a Walkthrough section, and no steps read
 *   stepsPartial        the rules say their steps are partial
 *   unsolved            the page carries `{{Unsolved}}`
 *   factionWordNoGate   a standing word in a faction sentence, and no gate read
 */
import type { QuestEntry } from '../../src/shared/types'
import type { QuestDetail } from '../../src/shared/quests/types'
import type { QuestNames } from './questNames'
import { linkTargets } from './questPage'
import type { WikiSection } from './questPage'
import { isBareStep } from './questReviewCompare'
import { cleanWikitext, pageSections } from './questReviewTrim'
import { nameCore } from './questReviewValidate'

export const SIGNALS = ['proseSteps', 'uncoveredHandIn', 'unaccountedItems', 'walkthroughNoSteps', 'stepsPartial', 'unsolved', 'factionWordNoGate'] as const
export type NeedSignal = (typeof SIGNALS)[number]

export interface SignalInput {
  catalog: QuestEntry
  rules: QuestDetail
  wikitext: string
  names: QuestNames
}

export interface SignalResult {
  signals: NeedSignal[]
  /** a signal's evidence is in a Notes section: the reader gets that section too */
  inNotes: boolean
  /** one line per finding, for the reader and the report */
  why: string[]
}


const HANDIN_RE = /\b(?:hand(?:s|ed)?|give[sn]?|gave|turn(?:s|ed)?\s+in|returns?|receive[sd]?)\b/i
const STANDING_RE = /\b(?:ally|warmly|kindly|amiable|indifferent|apprehensive|dubious|threatening|scowls?)\b/i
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

function unaccounted(inp: SignalInput): string[] {
  const steps = inp.rules.steps ?? []
  const held = new Set([...steps.flatMap((s) => [...(s.gives ?? []), ...(s.needs ?? [])].map((n) => n.item)), ...steps.flatMap((s) => s.receives ?? []), ...(inp.rules.handIns ?? []).map((h) => h.item)].map(nameCore))
  return (inp.catalog.requiredItems ?? []).filter((i) => !held.has(nameCore(i)))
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
  const missing = unaccounted(inp)
  if (missing.length > 0) hit('unaccountedItems', `required items no step or hand-in accounts for: ${missing.slice(0, 8).join(', ')}`)
  if (scan.hasWalkthrough && steps.length === 0) hit('walkthroughNoSteps', 'the page has a Walkthrough section and the rules read no steps')
  if ((inp.rules as { stepsPartial?: boolean }).stepsPartial === true) hit('stepsPartial', 'the rules marked their steps partial')
  if (inp.rules.unsolved === true) hit('unsolved', 'the page carries {{Unsolved}}')
  const faction = hasGate(inp.rules) ? [] : factionSentences([lead, ...scan.body, ...scan.notes])
  if (faction.length > 0) hit('factionWordNoGate', `a standing in a faction sentence and no gate read: "${faction[0].slice(0, 100)}"`)
  out.inNotes = noteHandIns.length > 0 || (faction.length > 0 && factionSentences(scan.notes).length > 0)
  return out
}
