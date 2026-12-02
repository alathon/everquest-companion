/**
 * The standing a quest requires, where the page says so in a sentence instead of a header row. PURE.
 *
 * Read on the cached quest pages (2026-12-02). Only sentences worded as a requirement count; a
 * standing word alone is English ("kindly", "indifferent"):
 *
 *   KINDLY or higher faction is required with Coldain for all Thurgadin armor quests.
 *   Ally faction (Kromzek) is required for all Kael armor quests.
 *   You must have Amiable faction to complete this quest.
 *   This requires at least Amiable faction.
 *   '''Requires Amiable faction with [[Priests of Mischief]].'''
 *   A faction level of at least Indifferent is sufficient for the turn in
 *   Faction Required: Storm Guard (Min: Amiable)
 *   Warmly Faction Needed
 *
 * The faction is the one the sentence links, names in brackets or names after "with"; it is left
 * out when the sentence names none (never inferred from the giver). An NPC's own speech, a
 * faction-hit list and a checklist line (its step carries its own gate) are not read.
 *
 * A page can state two standings for one faction (The Fiery Avenger: "Warmly or higher" in the
 * checklist's lead, "Amiable ... is enough" in a later note). `strictestGates` keeps the stricter
 * and says the page disagreed with itself, for the audit.
 */
import type { QuestFactionGate } from '../../src/shared/quests/types'
import { linkTargets, stripMarkup } from './questPage'

const STANDINGS = ['Ally', 'Warmly', 'Kindly', 'Amiable', 'Indifferent', 'Apprehensive', 'Dubious', 'Threatening', 'Scowls']
const WORD = String.raw`(ally|warmly|kindly|amiabl[ey]|indifferent(?:ly)?|apprehensive(?:ly)?|dubious(?:ly)?|threatening(?:ly)?)`
const ENOUGH = String.raw`(?:is|are)\s+(?:required|needed|necessary|sufficient|enough)\b`

const SENTENCE_RES = [
  new RegExp(String.raw`\b${WORD}\b(?:\s+or\s+(?:higher|better|above))?\s+faction\b[^.]{0,60}?\b${ENOUGH}`, 'i'),
  new RegExp(String.raw`\b(?:must|need to|needs to|have to)\s+(?:have|be)\b[^.]{0,30}?\b${WORD}\b[^.]{0,20}?\bfaction\b`, 'i'),
  new RegExp(String.raw`\brequires?\b[^.]{0,20}?\b${WORD}\b[^.]{0,10}?\bfaction\b`, 'i'),
  new RegExp(String.raw`\bfaction\b[^.]{0,30}?\bat least\s+${WORD}\b[^.]{0,20}?\b${ENOUGH}`, 'i'),
  new RegExp(String.raw`\bfaction required:[^.]{0,60}?\b${WORD}\b`, 'i'),
  new RegExp(String.raw`\b${WORD}\s+faction\s+(?:needed|required)\b`, 'i'),
  new RegExp(String.raw`\b${WORD}\s+with\s+[^.]{0,40}?\bis\s+(?:enough|sufficient)\b`, 'i')
]

const NOT_RE = /\b(?:not|n't|no longer|without|unknown|unsure|unconfirmed|(?:higher|better|more) than)\b|\?/i
const WORD_G = new RegExp(String.raw`\b${WORD}\b`, 'gi')
const SPEECH_RE = /\b(?:says?|shouts?|replies|responds|exclaims|tells you)\b,?\s*['"]|^\s*:?\s*You say\b/i
const LIST_LINE_RE = /^\s*[*#:]+\s*/
const MAX_TEXT = 140

function standingOf(word: string): string {
  const w = word.toLowerCase()
  return STANDINGS.find((s) => w.startsWith(s.toLowerCase().slice(0, 6))) ?? word
}

/** The faction a requirement sentence names: linked, in brackets, after "with", or after `Faction Required:`. */
function factionIn(sentence: string, linked: readonly string[], isFaction: (name: string) => boolean): string | undefined {
  const byLink = linked.find((t) => isFaction(t) && sentence.toLowerCase().includes(t.toLowerCase()))
  if (byLink !== undefined) return byLink
  const spots = [/\(([^()]{3,40})\)/.exec(sentence)?.[1], /\bwith\s+(?:the\s+)?([A-Z][\w' ]{2,40})/.exec(sentence)?.[1], /\bfaction required:\s*([A-Z][\w' ]{2,40})/i.exec(sentence)?.[1]]
  for (const spot of spots) {
    const words = (spot ?? '').trim().split(/\s+/).filter(Boolean)
    for (let n = Math.min(words.length, 5); n > 0; n--) {
      const name = words.slice(0, n).join(' ')
      if (isFaction(name)) return name
    }
  }
  return undefined
}

function gateOf(sentence: string, linked: readonly string[], isFaction: (name: string) => boolean): QuestFactionGate | undefined {
  // A sentence that names two standings (`High amiable/kindly faction required`) states neither.
  if (new Set([...sentence.matchAll(WORD_G)].map((m) => standingOf(m[1]))).size > 1) return undefined
  for (const pattern of SENTENCE_RES) {
    const m = pattern.exec(sentence)
    if (!m || NOT_RE.test(sentence.slice(0, m.index + m[0].length))) continue
    const text = sentence.length <= MAX_TEXT ? sentence : sentence.slice(0, MAX_TEXT - 1).trimEnd() + '…'
    const faction = factionIn(sentence, linked, isFaction)
    const gate: QuestFactionGate = { standing: standingOf(m[1]), text }
    return faction === undefined ? gate : { faction, ...gate }
  }
  return undefined
}

/** The gates a page's own sentences state, in page order. `skip` holds the checklist's lines as the page shows them. */
export function proseFactionGates(wikitext: string, isFaction: (name: string) => boolean, skip: ReadonlySet<string>): QuestFactionGate[] {
  const out: QuestFactionGate[] = []
  let inFacblock = false
  for (const line of wikitext.replace(/\r\n/g, '\n').split('\n')) {
    if (/<div[^>]*facblock/i.test(line)) inFacblock = true
    const quiet = inFacblock || SPEECH_RE.test(stripMarkup(line))
    if (/<\/div>/i.test(line)) inFacblock = false
    const text = stripMarkup(line.replace(LIST_LINE_RE, '')).replace(/\s+/g, ' ').trim()
    if (quiet || text === '' || skip.has(text) || line.trim().startsWith('|') || line.trim().startsWith('!')) continue
    const linked = linkTargets(line)
    for (const sentence of text.split(/(?<=[.!])\s+(?=[A-Z'(])/)) {
      const gate = gateOf(sentence.trim(), linked, isFaction)
      if (gate) out.push(gate)
    }
  }
  return out
}

const rank = (g: QuestFactionGate): number => STANDINGS.indexOf(g.standing)

/**
 * One gate per faction: the strictest the page states. A gate that names no faction is the same
 * requirement as the only named one when there is exactly one. `disagrees` is true when one faction
 * was given two standings.
 */
export function strictestGates(gates: readonly QuestFactionGate[]): { gates: QuestFactionGate[]; disagrees: boolean } {
  const named = new Set(gates.filter((g) => g.faction !== undefined).map((g) => (g.faction ?? '').toLowerCase()))
  const only = named.size === 1 ? [...named][0] : undefined
  const best = new Map<string, QuestFactionGate>()
  let disagrees = false
  for (const g of gates) {
    const key = g.faction?.toLowerCase() ?? only ?? ''
    const prev = best.get(key)
    if (!prev) {
      best.set(key, g)
      continue
    }
    if (prev.standing !== g.standing) disagrees = true
    const stricter = rank(g) < rank(prev) ? g : prev
    // The stricter standing, and the faction's name from whichever of the two states it.
    best.set(key, stricter.faction === undefined && (prev.faction ?? g.faction) !== undefined ? { faction: prev.faction ?? g.faction, ...stricter } : stricter)
  }
  return { gates: [...best.values()], disagrees }
}
