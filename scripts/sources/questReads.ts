/**
 * The text a quest item prints to the log when it is right-clicked, for the items quest steps say to
 * read (owner, 2026-12-05, asked whether the app should read that text and tick required "right-click
 * to read" steps for every player: "sure tick it").
 *
 * The game prints the item's text as a plain line, no prefix ("[ts] As you stare into the fading embers
 * within your palm, ..."), so only a known text can say a line is a read. The engine's `questReads`
 * module matches log lines against this file (`fold/src/modules/quest_reads.rs`, which embeds it) and
 * serves `{ ts, item }`; the Quests tab ticks the read step (questState.ts `readVerdict`).
 *
 * WHERE A TEXT COMES FROM, committed files only (no network, like the rest of the pack):
 *   1. the item's own page in the quest cache, its `|bookcontents =` (the Burning Souls are in the
 *      Quests category, so their pages are cached beside the quest pages);
 *   2. else the quest pages' quote of it: the `:`-indented line right after a line that links the item
 *      and says click.
 * One paragraph only (the log prints one line); a label line ("After right-clicking:") is dropped.
 * UNAMBIGUOUS: quotes that disagree with each other give no text; two items with one text give neither.
 * An item page and a quote that disagree are reported, the item page's text kept.
 */
import { questReadItem } from '../../src/shared/quests/questStepRole'
import type { QuestDetailIndex } from '../../src/shared/quests/types'
import { questWikitext } from './questPackInputs'
import type { QuestPageMember } from './questPackInputs'
import { titleKey } from './questPage'

export const QUEST_READS_FILE = 'src/renderer/src/data/eqlegends/questReads.json'

const NOTE =
  'The text each quest item prints to the log when right-clicked, for the items quest steps say to read: the item page\'s bookcontents, ' +
  'else the quest pages\' quote. Written by scripts/build-quest-pack.mts (scripts/sources/questReads.ts); the engine embeds it ' +
  '(fold/src/modules/quest_reads.rs). Do not edit.'

export interface QuestReadsBuild {
  /** item (as its read step names it) -> its text */
  reads: Record<string, string>
  /** read items with no text: no item page text and no quote, or quotes that disagree */
  noText: string[]
  /** what was reported along the way (a quote that disagrees with the item page, two items sharing a text) */
  notes: string[]
}

/** The comparison key, the engine's `quest_reads.rs read_key`: quotes straightened, whitespace folded, lower case. */
export function readKey(text: string): string {
  return text
    .replace(/[\u2018\u2019\u00b4`]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

/** Wiki markup out of one line: links to their words, bold and italics marks and line breaks gone. */
function plain(line: string): string {
  return line
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'{2,}/g, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/^:+\s*/, '')
    .trim()
}

/** A label before the text ("After right-clicking:", "After clicked on:"): short and ending in a colon. */
const isLabel = (line: string): boolean => line.length <= 40 && line.endsWith(':')

/** One paragraph of text, or undefined (nothing, or more than one paragraph: the log prints one line). */
export function readText(raw: string): string | undefined {
  const lines = raw.split('\n').map(plain).filter((l) => l !== '' && !isLabel(l))
  if (lines.length !== 1) return undefined
  return lines[0].replace(/\s+/g, ' ')
}

/** An item page's `|bookcontents =`, as one paragraph of text. */
export function bookText(wikitext: string): string | undefined {
  const m = /\|\s*bookcontents\s*=([\s\S]*?)(?=\n\|\s*[a-z_]+\s*=|\n\}\})/i.exec(wikitext.replace(/\r\n/g, '\n'))
  return m === null ? undefined : readText(m[1])
}

const escaped = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The line tells you to click: "Right click the Soul", "right-click it:"; never "the clicked version", "non-clickable". */
const CLICK = /\b(?:right[- ]?)?click(?!ed|able)\b/i
/** An NPC's words quoted on the page ("Lord Grimrot says, 'You have served me well.'"): no item's text. */
const SPEECH = /^[^,']{1,60} (?:says|whispers|shouts|tells you|emotes),/

/** A quest page's quotes of `item`'s text: the `:` line right after a line that links it and tells you to click. */
export function pageQuotes(wikitext: string, item: string): string[] {
  const link = new RegExp(`\\[\\[\\s*${escaped(item).replace(/\\ /g, '[ _]')}\\s*(?:\\||\\]\\])`, 'i')
  const lines = wikitext.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []
  lines.forEach((line, i) => {
    if (!link.test(line) || !CLICK.test(line)) return
    const next = lines.slice(i + 1).find((l) => l.trim() !== '')
    const text = next?.startsWith(':') ? readText(next) : undefined
    if (text !== undefined && !SPEECH.test(text)) out.push(text)
  })
  return out
}

/** Every item a quest step says to read (`questReadItem`), first spelling kept, with the pages naming it. */
export function readItems(details: QuestDetailIndex): Map<string, { item: string; pages: Set<string> }> {
  const out = new Map<string, { item: string; pages: Set<string> }>()
  for (const [page, d] of Object.entries(details)) {
    for (const s of d.steps ?? []) {
      const item = questReadItem(s.text)
      if (item === undefined) continue
      const key = titleKey(item)
      const had = out.get(key) ?? { item, pages: new Set<string>() }
      had.pages.add(page)
      out.set(key, had)
    }
  }
  return out
}

interface ReadInputs {
  root: string
  members: readonly QuestPageMember[]
  details: QuestDetailIndex
}

/** A page's cached wikitext by its title, or null when the quest cache does not hold it. */
type WikiOf = (title: string) => string | null

/** One item's text: its page's own, else the quotes when they agree. */
function itemText(item: string, pages: ReadonlySet<string>, wikiOf: WikiOf, notes: string[]): string | undefined {
  const own = ((): string | undefined => {
    const w = wikiOf(item)
    return w === null ? undefined : bookText(w)
  })()
  const quotes = [...pages].flatMap((p) => {
    const w = wikiOf(p)
    return w === null ? [] : pageQuotes(w, item)
  })
  const keys = new Set(quotes.map(readKey))
  if (own !== undefined) {
    if (keys.size > 0 && (keys.size > 1 || !keys.has(readKey(own)))) notes.push(`${item}: a quest page quotes other words than its item page (the item page's kept)`)
    return own
  }
  if (keys.size > 1) notes.push(`${item}: the quest pages quote ${String(keys.size)} different texts (none kept)`)
  return keys.size === 1 ? quotes[0] : undefined
}

/** The texts of every read item (see the header). */
export function buildQuestReads(x: ReadInputs): QuestReadsBuild {
  const idOf = new Map(x.members.map((m) => [titleKey(m.title), m.pageid]))
  const wikiOf: WikiOf = (title) => {
    const id = idOf.get(titleKey(title))
    return id === undefined ? null : questWikitext(x.root, id)
  }
  const notes: string[] = []
  const noText: string[] = []
  const found: [string, string][] = []
  for (const { item, pages } of readItems(x.details).values()) {
    const text = itemText(item, pages, wikiOf, notes)
    if (text === undefined) noText.push(item)
    else found.push([item, text])
  }
  const byKey = new Map<string, string[]>()
  for (const [item, text] of found) byKey.set(readKey(text), [...(byKey.get(readKey(text)) ?? []), item])
  const reads: Record<string, string> = {}
  for (const [item, text] of found.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const sharing = byKey.get(readKey(text)) ?? []
    if (sharing.length > 1) {
      notes.push(`${item}: shares its text with ${sharing.filter((i) => i !== item).join(', ')} (neither kept)`)
      continue
    }
    reads[item] = text
  }
  return { reads, noText: noText.sort(), notes }
}

/** The file's text: the note, then one item per line. */
export function questReadsJson(reads: Record<string, string>): string {
  const lines = Object.keys(reads)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .map((k) => `${JSON.stringify(k)}: ${JSON.stringify(reads[k])}`)
  const body = lines.length === 0 ? '{}' : `{\n${lines.join(',\n')}\n}`
  return `{\n"note": ${JSON.stringify(NOTE)},\n"reads": ${body}\n}\n`
}
