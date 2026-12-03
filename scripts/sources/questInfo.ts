/**
 * The facts a quest page states once, outside its steps: the standing its header requires, where
 * its giver stands, whether it is an epic, whether the wiki marks it unsolved. PURE.
 *
 * Measured on the cached quest pages (2026-12-02):
 *  - Header rows that name a faction requirement: `Required Faction` 61, `Minimum Faction` 5,
 *    `Faction` 3, `Faction Needed` 2, `Faction required to start quest` 2, `Primary Faction` 1; 65
 *    of them state one standing and become a gate (questFactionGate.ts).
 *  - The giver's position in the header cell on 6 pages: `[[Karam Dragonforge]] (4109, 918)`,
 *    `[[Marlyn McMerin]] Loc: -3813, 1668, -102`, `(loc: 59, 350, -27.81)`.
 *  - `Your Location is -4.05, -70.53, 3.81` (the game's own `/loc` line, pasted) on 24 pages. It is
 *    the giver's only when it stands before the page's first say line and that line greets the giver.
 *  - A sentence that opens with the giver and states a `/loc` (`[[Lysbith McNaff]] is one of the
 *    warrior guildmasters ... (/loc 566, -412)`).
 *  - `Related Quests` rows on 4 pages, all bare links: none states an order, so none is a prerequisite.
 *  - `{{Unsolved}}` on 15 pages.
 *  - `{{Delete}}` / `{{delete|reason}}` on 17 pages (`wikiDeletedReason`).
 */
import type { QuestFactionGate, QuestLoc } from '../../src/shared/quests/types'
import { QUEST_WIKI_DELETED_DEFAULT } from '../../src/shared/quests/questWikiDeleted'
import { factionGateOfRow } from './questFactionGate'
import { linkTargets, stripMarkup, titleKey, topTableRows } from './questPage'

const NUM = String.raw`([+-]?\d+(?:\.\d+)?)`
const TRIPLE = String.raw`${NUM}\s*,\s*${NUM}(?:\s*,\s*${NUM})?`
const CELL_LOC_RE = new RegExp(String.raw`\]\][^\d\[]{0,12}?${TRIPLE}`)
const YOUR_LOC_RE = new RegExp(String.raw`your location is\s+${TRIPLE}`, 'i')
/** In the giver's own sentence: `/loc 12, 34`, `location: (12, 34)`, `is located at -206, -677`, `may be found at 981.29, -101.52`. */
const SLASH_LOC_RE = new RegExp(String.raw`(?:\/loc|\bloc(?:ation)?\b|\b(?:located|found|standing|stands)\s+at\b)[\s:]*\(?\s*${TRIPLE}`, 'i')
const SAY_RE = /^[\s:;*'<>a-z="#-]*you say\b/i

function locOf(m: RegExpExecArray | null): QuestLoc | undefined {
  if (!m) return undefined
  const loc: QuestLoc = { y: Number(m[1]), x: Number(m[2]) }
  if (m[3] !== undefined) loc.z = Number(m[3])
  return loc
}

/** The header rows whose label names a faction requirement, as gates. */
export function headerFactionGates(wikitext: string, isFaction: (name: string) => boolean): QuestFactionGate[] {
  const rows = topTableRows(wikitext) ?? {}
  const out: QuestFactionGate[] = []
  for (const [label, cell] of Object.entries(rows)) {
    if (!/\bfaction\b/.test(label)) continue
    const gate = factionGateOfRow(cell, isFaction)
    if (gate) out.push(gate)
  }
  return out
}

/** `Your Location is ...` above the page's first say line, when that line greets the giver. */
function locBeforeGreeting(lines: readonly string[], giver: string): QuestLoc | undefined {
  const firstSay = lines.findIndex((l) => SAY_RE.test(l))
  if (firstSay < 0 || !titleKey(stripMarkup(lines[firstSay])).includes(`hail, ${titleKey(giver)}`)) return undefined
  const at = lines.slice(0, firstSay).findIndex((l) => YOUR_LOC_RE.test(l))
  return at < 0 ? undefined : locOf(YOUR_LOC_RE.exec(lines[at]))
}

/** A line that opens with the giver and states a `/loc` in its first sentence. */
function locInGiverSentence(lines: readonly string[], giver: string): QuestLoc | undefined {
  const key = titleKey(giver)
  for (const line of lines) {
    const text = stripMarkup(line)
    if (!titleKey(text).startsWith(key)) continue
    const sentence = text.split(/\.\s+(?=[A-Z])/)[0]
    const loc = locOf(SLASH_LOC_RE.exec(sentence))
    if (loc) return loc
  }
  return undefined
}

/** Where the giver stands, when the header cell or the page says so. */
export function giverLoc(wikitext: string, giver: string | undefined): QuestLoc | undefined {
  if (giver === undefined) return undefined
  const rows = topTableRows(wikitext) ?? {}
  const cell = Object.entries(rows).find(([label]) => label.includes('giver'))?.[1] ?? ''
  const inCell = locOf(CELL_LOC_RE.exec(cell))
  if (inCell) return inCell
  const lines = wikitext.replace(/\r\n/g, '\n').split('\n')
  return locBeforeGreeting(lines, giver) ?? locInGiverSentence(lines, giver)
}

const ORDER_RE = /\b(?:after|requires?|prerequisite|must (?:first )?complete|first complete|follows|continues)\b/i

/** The quests a `Related Quests` row names as coming first. A row of bare links states no order. */
export function headerPrereqs(wikitext: string): string[] {
  const rows = topTableRows(wikitext) ?? {}
  const cell = Object.entries(rows).find(([label]) => label.includes('related quest'))?.[1]
  return cell !== undefined && ORDER_RE.test(stripMarkup(cell)) ? linkTargets(cell) : []
}

/**
 * A page's own sentence that it follows another quest, the link right after the words:
 * `After completing [[The Mudtoes]] ...`, `Following from the end of the previous quest,
 * [[Something is Wrrrong]]...`, `This is a continuation of the [[Aviak Chicks]] quest`, `a follow-up
 * to the [[Cold Iron]] ...`. The link may be an NPC (`At the end of the previous quest, [[Betti
 * Frostweaver]] told you ...`): the caller keeps only the ones that are quest pages.
 */
const FOLLOWS_RE = /\b(?:after (?:completing|finishing)|previous quest,?|continuation of|follow-?up to|this quest\b[^.[\]]{0,40}?\bfollows|must (?:first )?complete)\s+(?:the\s+)?(?:quest\s+)?\[\[\s*([^\]|#]+?)\s*(?:\|[^\]]*)?\]\]/gi

export function prosePrereqs(wikitext: string): string[] {
  return [...wikitext.matchAll(FOLLOWS_RE)].map((m) => m[1].replace(/_/g, ' ').trim())
}

const EPIC_TAGS = new Set(['epics', 'epicquests'])

/** An epic quest page: the era banner says so, or the title is `<Class> Epic Quest`. */
export function isEpic(page: string, eraTag: string | undefined): boolean {
  return EPIC_TAGS.has((eraTag ?? '').toLowerCase().replace(/\s+/g, '')) || /\bEpic Quest$/i.test(page)
}

export function isUnsolved(wikitext: string): boolean {
  return /\{\{\s*Unsolved\b/i.test(wikitext)
}

/** The page's first `{{Delete}}` / `{{delete|reason}}`; an unclosed one runs to the end of its line (Rat Teeth: `{{delete|... quest]]`). */
const DELETE_RE = /\{\{\s*delete\s*(?:\|([^\n]*?))?\s*(?:\}\}|$)/im
const DELETE_REASON_MAX = 160

/** The template's parameters split at `|` outside a `[[link|label]]`. */
function templateParams(inner: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (let i = 0; i < inner.length; i++) {
    const two = inner.slice(i, i + 2)
    if (two === '[[' || two === ']]') {
      depth = Math.max(0, depth + (two === '[[' ? 1 : -1))
      cur += two
      i++
    } else if (inner[i] === '|' && depth === 0) {
      out.push(cur)
      cur = ''
    } else cur += inner[i]
  }
  return [...out, cur]
}

/**
 * The wiki's `{{Delete}}` tag (QuestDetail.wikiDeleted): its first unnamed parameter, markup stripped and
 * cut at 160 characters; `QUEST_WIKI_DELETED_DEFAULT` when it gives none; undefined when the page has no
 * tag. Read from the cached page as it is, before any trim. A tag inside a comment or `<nowiki>` is no tag.
 * Measured 2026-12-02: 17 pages (9 `{{Delete|No longer in game}}`, 4 bare, 4 other reasons, one unclosed).
 */
export function wikiDeletedReason(wikitext: string): string | undefined {
  const text = wikitext.replace(/<!--[\s\S]*?(?:-->|$)/g, ' ').replace(/<nowiki\s*>[\s\S]*?(?:<\/nowiki\s*>|$)/gi, ' ')
  const m = DELETE_RE.exec(text)
  if (!m) return undefined
  const first = templateParams(m[1] ?? '').find((p) => !/^\s*[\w ]+\s*=/.test(p)) ?? ''
  const reason = stripMarkup(first).replace(/\[\[|\]\]/g, '').replace(/\s+/g, ' ').trim().slice(0, DELETE_REASON_MAX).trim()
  return reason === '' ? QUEST_WIKI_DELETED_DEFAULT : reason
}
