// shared/quests/questTalk.ts — A TALK TICKS ITSELF FROM WHAT THE NPC SAID BACK (owner, 2026-12-06, asked whether quest
// talk steps should tick from the NPC's reply line: "Yes"; Malkil's report: for Broom of Trilon his log has `Vira says,
// 'I will construct a replica of the broom of Trilon for you'`, and for Shovel of Ponz `... 'I will create a replica of
// the shovel of Ponz for you'`). The evidence is the engine's `npcTalk` rows (shared/npcTalk.ts): each NPC line that
// answered the player's own say within 3 s. Pure.
//
// THE RULE, measured on the owner's log and archives and Malkil's (BRANCH_NOTES "Quests tab", MEASURED "NPC replies"):
//   * THE NPC: the row's NPC is the talk's (questNpcFold; a page's "Merchant Tyslin (North Felwithe)" drops its "(...)").
//   * THE PAGE'S QUOTE DECIDES when the page quotes the NPC's reply to these words (a say line with the same NPC and
//     words, MIN_QUOTE words at least): the NPC said a line holding the quote, or starting like it, the words in order,
//     QUOTE_SHARE of them, a word the page misspells counting (`sameWord`: "secrets" for the game's "secets"; the
//     page's "Soandso" / "______" for the player's name is no word).
//     A keyword answered by anything else is not the talk: in the two logs those answers were refusals (Priestess
//     Ghalea's "The Clerics of Underfoot have yet to see your faith", Diggins' "I can't quite trust you").
//   * NO QUOTE: the player said the words (every word of one of its keywords, the question words aside: "gnoll bounty"
//     does "What gnoll bounty?") and the NPC answered. The engine never files a faction's stock reply.
//   * NO WORDS: a talk that starts sub-quests (`starts`, questSubQuest.ts: "Get the Shovel of Ponz and Broom of Trilon
//     quests from Vira") is heard when each sub-quest's own start talk is (its page's last say line to that NPC quoting a
//     reply: "I will construct a replica of the broom of Trilon ..."). Any other talk with no words is heard when the NPC
//     named what the talk gives outside [brackets] (a [keyword] in a menu offers a topic, it gives nothing).
//   * After the quest's last Start over; the newest such line is the evidence.
// A Start card say line (QuestStartCard.tsx) is the same talk: its NPC, its words, its own quote.

import { damerauLevenshtein } from '../fuzzy'
import type { NpcTalkRow } from '../npcTalk'
import type { QuestGraphNode, QuestNodeEvidence } from './questGraphTypes'
import { questNpcFold } from './questSpawn'
import type { QuestSayLine } from './types'

/** A quote shorter than this says too little to decide (`Welcome.`): the words decide. */
const MIN_QUOTE = 2
/** A quote this long may sit anywhere in the line (an NPC's second sentence); a shorter one opens it. */
const LONG_QUOTE = 5
/** The share of the quote's words the line's head must hold, in order: the same NPC says long shared openings ("I will
 *  construct a replica of the broom of Trilon for you, but I will need ..." and "I will create a replica of the shovel
 *  of Ponz ..." share 22 of 27 words). */
const QUOTE_SHARE = 0.9
/** Words a say wraps its keyword in: "What of the Broom of Trilon?" is the keyword "broom of trilon". */
const FILLER = new Set('what of the a an about is are who where why how i im am me my to in on for tell please do does did can will would you your like'.split(' '))

/** Lower-cased words, quotes dropped (`haven't` → `havent`), every other mark a break. */
export function questTalkWords(s: string): string[] {
  const t = s
    .toLowerCase()
    .replace(/[`’´‘']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  return t === '' ? [] : t.split(' ')
}

/** How a page writes the player in a quote ("Oh thank you Soandso.", "Hello [name]."; underscores are no word). */
const PLAYER_MARK = /\bSoandso\b|\[(?:player|name)\]|\(character ?name\)|<name>/gi

/** A page's quote as words: the player's mark out, and where the page cut it off ("…") its last word, maybe cut too. */
function quoteWords(reply: string | undefined): string[] {
  if (reply === undefined) return []
  const words = questTalkWords(reply.replace(PLAYER_MARK, ' ').replace(/…\s*$/, ''))
  return /…\s*$/.test(reply) ? words.slice(0, -1) : words
}

/** The same word, or the page's spelling of it ("secrets" for the game's "secets", "withn", "Fairie", "Lucky" for
 *  "Luckily"): one edit (fuzzy.ts, a swapped pair is one) in a word of 4 letters or more, two in one of 6 or more; a
 *  shorter word only as itself ("the" is never "she"). "broom" is never "shovel". */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true
  const long = Math.max(a.length, b.length)
  if (long < 4) return false
  const cap = long >= 6 ? 2 : 1
  return damerauLevenshtein(a, b, cap) <= cap
}

/** How many of `a`'s words `b` holds in order (longest common subsequence, `sameWord`). */
function inOrder(a: readonly string[], b: readonly string[]): number {
  const row = new Array<number>(b.length + 1).fill(0)
  for (const x of a) {
    let diag = 0
    for (let j = 1; j <= b.length; j++) {
      const up = row[j] ?? 0
      row[j] = sameWord(x, b[j - 1] ?? '') ? diag + 1 : Math.max(up, row[j - 1] ?? 0)
      diag = up
    }
  }
  return row[b.length] ?? 0
}

/** The NPC's line is the one the page quotes. */
export function questReplyMatches(quote: string, text: string): boolean {
  const q = quoteWords(quote)
  if (q.length < MIN_QUOTE) return false
  const t = questTalkWords(text)
  if (q.length >= LONG_QUOTE && ` ${t.join(' ')} `.includes(` ${q.join(' ')} `)) return true
  const head = t.slice(0, q.length + Math.ceil(q.length / 4) + 2)
  return inOrder(q, head) >= QUOTE_SHARE * q.length
}

/** The player's say holds one of the talk's keywords. A list ("not, haven't seen, feed") is one keyword each; a hail is one. */
export function questSaidMatches(say: string, said: string): boolean {
  const got = new Set(questTalkWords(said))
  const keys = /^\s*hail\b/i.test(say) ? [say] : say.split(/,|"|\band\b|\bthen\b/i)
  return keys.some((k) => {
    const all = questTalkWords(k)
    const words = all.filter((w) => !FILLER.has(w))
    const need = words.length > 0 ? words : all
    return need.length > 0 && need.every((w) => got.has(w))
  })
}

/** The NPC key a talk and a row are matched by. */
export const questTalkNpcKey = (name: string): string => questNpcFold(name.replace(/\s*\([^)]*\)\s*$/, ''))

const BY_NPC = new WeakMap<readonly NpcTalkRow[], Map<string, NpcTalkRow[]>>()

/** The rows of one NPC, oldest first; the snapshot is split by NPC once. */
function rowsOf(rows: readonly NpcTalkRow[], npc: string): readonly NpcTalkRow[] {
  let byNpc = BY_NPC.get(rows)
  if (byNpc === undefined) {
    byNpc = new Map()
    for (const r of rows) {
      const k = questTalkNpcKey(r.npc)
      const list = byNpc.get(k)
      if (list === undefined) byNpc.set(k, [r])
      else list.push(r)
    }
    BY_NPC.set(rows, byNpc)
  }
  return byNpc.get(questTalkNpcKey(npc)) ?? []
}

/** The newest row after `after` passing `ok`. */
function newest(rows: readonly NpcTalkRow[], after: number, ok: (r: NpcTalkRow) => boolean): NpcTalkRow | undefined {
  let best: NpcTalkRow | undefined
  for (const r of rows) if (r.ts > after && (best === undefined || r.ts >= best.ts) && ok(r)) best = r
  return best
}

/** A [keyword] offers a topic; only the words around it say something. */
const namesOutside = (text: string, name: string): boolean =>
  ` ${questTalkWords(text.replace(/\[[^\]]*\]/g, ' ')).join(' ')} `.includes(` ${questTalkWords(name).join(' ')} `)

/** What one talk is checked against. */
export interface QuestTalkSpec {
  npc: string
  /** the words to say */
  say?: string
  /** the page's quote of the NPC's reply to them */
  reply?: string
  /** a talk with no words: what the NPC's line must name outside [brackets] (what the talk gives) */
  about?: readonly string[]
}

/** The newest line after `after` showing the talk happened (THE RULE, header). */
export function questTalkHeard(spec: QuestTalkSpec, rows: readonly NpcTalkRow[] | undefined, after = 0): NpcTalkRow | undefined {
  if (rows === undefined || rows.length === 0) return undefined
  const mine = rowsOf(rows, spec.npc)
  const { reply, say } = spec
  if (reply !== undefined && quoteWords(reply).length >= MIN_QUOTE) return newest(mine, after, (r) => questReplyMatches(reply, r.text))
  if (say !== undefined && questTalkWords(say).length > 0) return newest(mine, after, (r) => questSaidMatches(say, r.said))
  const hits = (spec.about ?? []).map((a) => newest(mine, after, (r) => namesOutside(r.text, a)))
  if (hits.length === 0 || hits.some((h) => h === undefined)) return undefined
  return hits.reduce((a, b) => ((b?.ts ?? 0) > (a?.ts ?? 0) ? b : a))
}

/** The page's quote of the NPC's reply to `say`: its say line with the same NPC and words. */
export function questTalkQuote(lines: readonly QuestSayLine[] | undefined, npc: string, say: string): string | undefined {
  const k = questTalkNpcKey(npc)
  const w = questTalkWords(say).join(' ')
  return lines?.find((l) => l.npc !== undefined && questTalkNpcKey(l.npc) === k && questTalkWords(l.say).join(' ') === w)?.reply
}

/** A Start card say line as a talk (its own quote); none when the page names no NPC for it. */
export function questSayLineTalk(l: QuestSayLine): QuestTalkSpec | undefined {
  return l.npc === undefined ? undefined : { npc: l.npc, say: l.say, ...(l.reply === undefined ? {} : { reply: l.reply }) }
}

/** A Start card's say lines, each with the newest line showing it said (undefined: not seen, or no NPC). */
export function questSayLinesHeard(lines: readonly QuestSayLine[] | undefined, rows: readonly NpcTalkRow[] | undefined, after = 0): (NpcTalkRow | undefined)[] {
  return (lines ?? []).map((l) => {
    const spec = questSayLineTalk(l)
    return spec === undefined ? undefined : questTalkHeard(spec, rows, after)
  })
}

/** A sub-quest's start talk with `npc`: its page's last say line to that NPC that quotes a reply. */
function startTalk(lines: readonly QuestSayLine[] | undefined, npc: string): QuestTalkSpec | undefined {
  const k = questTalkNpcKey(npc)
  const quoted = (lines ?? []).filter((l) => l.npc !== undefined && questTalkNpcKey(l.npc) === k && quoteWords(l.reply).length >= MIN_QUOTE)
  const last = quoted[quoted.length - 1]
  return last === undefined ? undefined : questSayLineTalk(last)
}

export type QuestTalkNode = Pick<QuestGraphNode, 'kind' | 'npc' | 'say' | 'item' | 'yields' | 'starts' | 'step'>

/** A talk node the log can tick: an NPC, and words, sub-quests it starts, or an item it gives (the panel's hint). */
export function questTalkTracked(n: Pick<QuestGraphNode, 'kind' | 'npc' | 'say' | 'item' | 'yields' | 'starts'>): boolean {
  if (n.kind !== 'talk' || n.npc === undefined) return false
  return (n.say ?? '').trim() !== '' || (n.starts?.length ?? 0) > 0 || n.item !== undefined || (n.yields?.length ?? 0) > 0
}

/** The talks a talk node stands for, every one to be heard; [] when the log cannot show it. */
export function questNodeTalks(n: QuestTalkNode, linesOf: (page: string) => readonly QuestSayLine[] | undefined): QuestTalkSpec[] {
  if (!questTalkTracked(n) || n.npc === undefined) return []
  const npc = n.npc
  if (n.say !== undefined && n.say.trim() !== '') {
    const reply = n.step === undefined ? undefined : questTalkQuote(linesOf(n.step.page), npc, n.say)
    return [{ npc, say: n.say, ...(reply === undefined ? {} : { reply }) }]
  }
  if (n.starts !== undefined && n.starts.length > 0) {
    const talks = n.starts.flatMap((page) => startTalk(linesOf(page), npc) ?? [])
    return talks.length === n.starts.length ? talks : []
  }
  return [{ npc, about: n.yields ?? (n.item === undefined ? [] : [n.item]) }]
}

export interface QuestTalkVerdict {
  state: 'done'
  why: 'talk'
  evidence: QuestNodeEvidence
}

/** What the talk rule reads beside the node: the `npcTalk` rows, a page's say lines, the quest's last Start over. */
export interface QuestTalkInput {
  talks: readonly NpcTalkRow[] | undefined
  linesOf: ((page: string) => readonly QuestSayLine[] | undefined) | undefined
  after: number
}

/** A talk step the log shows done: every talk it stands for heard after `after`; the newest line is the evidence. A
 *  tick of false, the player's own untick, is checked before this and stays. */
export function talkVerdict(n: QuestTalkNode, x: QuestTalkInput): QuestTalkVerdict | undefined {
  if (n.kind !== 'talk' || x.talks === undefined || x.talks.length === 0) return undefined
  const talks = questNodeTalks(n, x.linesOf ?? (() => undefined))
  if (talks.length === 0) return undefined
  let last: NpcTalkRow | undefined
  for (const t of talks) {
    const h = questTalkHeard(t, x.talks, x.after)
    if (h === undefined) return undefined
    if (last === undefined || h.ts > last.ts) last = h
  }
  return last === undefined ? undefined : { state: 'done', why: 'talk', evidence: { ts: last.ts, npc: last.npc, reply: last.text } }
}
