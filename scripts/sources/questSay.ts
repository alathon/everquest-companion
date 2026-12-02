/**
 * What the player says on a quest page, and what the NPC answers. PURE.
 *
 * Measured on the cached quest pages (2026-12-02): 3,996 lines hold `You say` on 783 pages. The
 * shape is the game's own chat line, pasted, with the NPC's line under it:
 *
 *   You say, 'What job?'
 *
 *   : Basher Nanrum says 'Me in charge of making torches ... getted Nanrum three fire beetle eyes ...'
 *
 * 3,582 of the lines are exactly `You say, '...'`; the rest carry decoration this reader takes
 * off: a leading `:`, `;` or `*`, bold or italic quotes, `<i>`, a `<span>`, double quotes, a
 * missing comma, a trailing full stop or `<br>`. The line under it names the speaker before
 * `says`; an emote (`Telin Darkforest scratches the coin ...`) gives no reply. Read: 3,813 say
 * lines on 773 quests, 3,459 with a reply, 3,499 with a speaker the header or a mob page names.
 *
 * `[keywords]` are the bracketed words of the NPC's own lines, kept apart from the say lines: a
 * keyword is what the NPC reacts to, not always what starts the quest.
 */
import type { QuestSayLine } from '../../src/shared/quests/types'
import { stripMarkup, titleKey } from './questPage'

/** The longest reply kept; the page has the rest. */
export const MAX_REPLY = 140
/** A second sentence is kept while the two together stay within this. */
const TWO_SENTENCES = 100
/** The most say lines kept for one page (the longest pages paste whole conversations for a dozen quests). */
export const MAX_SAY_LINES = 60

const DECOR_RE = /^[\s:;*#]+/
const SAY_RE = /^you say\b[,:]?\s*(.*)$/i
const SPEAKER_RE = /^(.{2,60}?)\s+(?:says?|shouts?|replies|responds|exclaims|whispers)\b,?\s*(?:to you,?\s*)?['"](.*)$/i
const KEYWORD_RE = /(?<!\[)\[([^[\]]{2,60})\](?!\])/g

/** A line with its indent, tags and bold or italic marks off. */
function bare(line: string): string {
  return line
    .replace(/<[^>]+>/g, '')
    .replace(DECOR_RE, '')
    .replace(/'{2,}/g, '')
    .trim()
}

/** The words between a chat line's quotes; a line with no closing quote runs to its end. */
function quoted(text: string): string {
  const t = text.trim()
  const open = t[0]
  if (open !== "'" && open !== '"') return t
  // The first closing quote ends it: what follows is the editor's note (`'I willin ta test.' (Note:
  // The phrase "I'm willing ..." also works)`) or a second saying. A single quote with a letter
  // after it is an apostrophe inside the words (`Teir'Dal`), not the end.
  const close = open === '"' ? t.indexOf(open, 1) : t.slice(1).search(/'(?![A-Za-z])/) + 1
  return (close > 0 ? t.slice(1, close) : t.slice(1)).trim()
}

function sayOf(line: string): string | undefined {
  const m = SAY_RE.exec(bare(line))
  if (!m) return undefined
  const said = stripMarkup(quoted(m[1])).trim()
  return said.length > 0 && said.length <= 160 ? said : undefined
}

interface Spoken {
  npc: string
  text: string
}

/** An NPC's chat line: who speaks and what, quotes off. */
function spokenOf(line: string): Spoken | undefined {
  const m = SPEAKER_RE.exec(bare(stripMarkup(line.replace(/'{2,}/g, ''))))
  if (!m || /^you$/i.test(m[1])) return undefined
  const text = m[2].replace(/['"]\s*$/, '').trim()
  return text ? { npc: m[1].trim(), text } : undefined
}

/** The first sentence of a reply, and the second when the two stay short; cut at MAX_REPLY. */
export function shortReply(text: string): string {
  const sentences = text.split(/(?<=[.!?])\s+/)
  let out = sentences[0]
  if (sentences.length > 1 && out.length + sentences[1].length + 1 <= TWO_SENTENCES) out += ' ' + sentences[1]
  return out.length <= MAX_REPLY ? out : out.slice(0, MAX_REPLY - 1).trimEnd() + '…'
}

export interface SayResult {
  sayLines: QuestSayLine[]
  keywords: string[]
}

/** The NPC a greeting names: `Hail, Basher Nanrum` -> the known NPC of that name. */
function hailed(say: string, known: ReadonlyMap<string, string>): string | undefined {
  const m = /^hail,?\s+(.+?)[.!]?$/i.exec(say)
  return m ? known.get(titleKey(m[1])) : undefined
}

/** The reply under a say line: the next line that is not blank, when an NPC speaks it. */
function replyAfter(lines: readonly string[], at: number): Spoken | undefined {
  let j = at + 1
  while (j < lines.length && bare(lines[j]) === '') j++
  return j < lines.length ? spokenOf(lines[j]) : undefined
}

function keywordsOf(lines: readonly string[]): string[] {
  const seen = new Map<string, string>()
  for (const line of lines) {
    const spoken = spokenOf(line)
    if (!spoken) continue
    for (const m of line.replace(/\[\[[^\]]*\]\]/g, ' ').matchAll(KEYWORD_RE)) {
      const word = stripMarkup(m[1]).trim()
      if (word && !/^(?:sic|\d+)$/i.test(word) && !seen.has(word.toLowerCase())) seen.set(word.toLowerCase(), word)
    }
  }
  return [...seen.values()]
}

/**
 * Who a chat line's lead names. The words before `says` are a name (`Basher Nanrum`), or a name and
 * what it does (`Abe the Abandoned shakes his head in amusement and`), or no name at all (`She`): the
 * longest run of leading words that is an NPC of the page's header or a mob page is the speaker.
 */
function speakerOf(lead: string, known: ReadonlyMap<string, string>, isNpc: (name: string) => boolean): string | undefined {
  const words = lead.replace(/[^\w`' -]+/g, ' ').trim().split(/\s+/).slice(0, 6)
  for (let n = words.length; n > 0; n--) {
    const cand = words.slice(0, n).join(' ')
    const header = known.get(titleKey(cand))
    if (header !== undefined) return header
    if (isNpc(cand)) return cand
  }
  return undefined
}

/**
 * The page's say lines, in page order, each once. `npcs` are the names the page's header gives
 * (giver, related NPCs) and `isNpc` knows the mob pages: a speaker or a greeted name is kept only
 * when it is one of them, written the header's way.
 */
export function parseSayLines(wikitext: string, npcs: readonly string[], isNpc: (name: string) => boolean = () => false): SayResult {
  const known = new Map(npcs.map((n) => [titleKey(n), n]))
  const lines = wikitext.replace(/\r\n/g, '\n').split('\n')
  const sayLines: QuestSayLine[] = []
  const seen = new Set<string>()
  lines.forEach((line, i) => {
    const say = sayOf(line)
    if (say === undefined || sayLines.length >= MAX_SAY_LINES) return
    const reply = replyAfter(lines, i)
    const npc = (reply ? speakerOf(reply.npc, known, isNpc) : undefined) ?? hailed(say, known)
    // The same words again are a new line only when another NPC answers them.
    const key = `${npc ?? ''}\n${say}`.toLowerCase()
    const plain = `\n${say}`.toLowerCase()
    if (seen.has(key) || (reply === undefined && seen.has(plain))) return
    seen.add(key).add(plain)
    const out: QuestSayLine = npc === undefined ? { say } : { npc, say }
    if (reply) out.reply = shortReply(reply.text)
    sayLines.push(out)
  })
  return { sayLines, keywords: keywordsOf(lines) }
}
