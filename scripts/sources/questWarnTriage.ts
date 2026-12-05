/**
 * A step's danger mark means something that can hurt the player (owner, 2026-12-02: "there is a page
 * that says a barbarian will kill anyone in wolf form in one quest, that's important tidits ya know?").
 * PURE, no model. Run on the FINAL steps (rule-read and override alike, questStepFacts.ts
 * `withPageFacts`), so a reader's `warn` is held to the same bar as the rules'.
 *
 * A `warn` stays only when one of its sentences has a shape of the closed list below (DANGER_SHAPES).
 * Otherwise:
 *   - NPC dialogue (first person outside quotes: "You are lucky I do not strike you down") or a text
 *     with no content is DROPPED;
 *   - anything else is a quiet `note`, a tip the page states (`Duggin Scumber is a fast runner.`,
 *     `large Qeynos faction hits`: a faction fact is the faction marks' business, not a danger).
 * A step that already has a `note` (an AI reading's, READER.md) keeps it; a warn that is no danger joins
 * it (`joinNotes`: one fact is said once), never writes over it.
 */
import { joinNotes } from '../../src/shared/quests/questStepRole'

export interface DangerShape {
  name: string
  re: RegExp
}

/**
 * The closed list, measured 2026-12-02 on the 171 warns of the committed pack (rules and the first
 * full AI review). Each is a way the step can hurt: an NPC or guards attack, items are lost, a
 * turn-in fails, the player becomes attackable, an enemy spawns, a trap.
 */
export const DANGER_SHAPES: readonly DangerShape[] = [
  // an NPC, the guards or the room attack
  { name: 'attacks', re: /\b(?:attacks?|attacked|attacking|aggro(?:s|'d|ed)?|aggressive|punch(?:es)? you|strikes? you|hits? you)\b/i },
  { name: 'kill on sight', re: /\bk\.?o\.?s\b|\bkill(?:ed)?[- ]on[- ]sight\b/i },
  { name: 'kills you', re: /\bkills? anyone\b|\bwill kill you\b|\byou(?:'ll| will| may| might)?(?: \w+)? (?:get|be) (?:killed|murdered)\b|\bgetting killed by\b|\bassassinat|\bpunishment of death\b/i },
  { name: 'assist', re: /\bassist\b|\b(?:will|might|may) help (?:him|her)\b/i },
  // items lost, eaten, stolen, kept, or no reward for them
  { name: 'items lost', re: /\b(?:lose|loses|losing|lost)\b(?![^.]*\bfaction)|\b(?:eat|eats|ate|eaten)\b|\bstol(?:e|en)\b|\bconsumed\b|\bdisappear\b|\b(?:not|never) return\b/i },
  { name: 'no reward', re: /\bno reward\b|\bnot give (?:you )?(?:a |any )?reward\b|\bonly (?:be )?rewarded for\b/i },
  // a hand-in that must be made one way, or fails
  { name: 'all at once', re: /\ball at once\b|\bat the same time\b|\bsame trade\b|\bindividually\b|\b(?:cannot|can't) MQ\b/i },
  { name: 'turn-in fails', re: /\b(?:turn[- ]?ins?|hand[- ]?ins?|trade|quest) will fail\b/i },
  { name: 'do not give', re: /\b(?:do not|don't|dont|never) (?:give|hand)\b/i },
  { name: 'not while invisible', re: /\b(?:do not|don't|dont|not|never)\b[^.]{0,40}\b(?:invis\w*|IVU|hide|feign(?:ed)?(?: death)?|FD)\b|\b(?:feign(?:ed)? death|invis\w*|IVU)\b[^.]{0,30}\b(?:will not|won't|do not|does not|not) work\b/i },
  // the player becomes attackable
  { name: 'attackable', re: /\bpvp\b|\bcan (?:now )?be (?:harmed|attacked)\b|\battackable\b/i },
  // the step brings an enemy
  { name: 'spawns', re: /\b(?:spawns|repops?)\s+(?:as\s+|an?\s+|the\s+|[A-Z])/ },
  { name: 'spawns', re: /\bto spawn\b|\bspawns? an? (?:enemy|mob)\b/i },
  { name: 'trap', re: /\btraps?\b/i },
  // a warning an editor wrote for players (owner, 2026-12-02: "beware the zombies, they attack at night"):
  // never an NPC's own speech (triageWarn drops first-person lines for this shape)
  { name: 'beware', re: /\bbeware\b(?![^.]*\bfaction)|\bbe (?:very |extremely |really )?careful\b|\bcareful of\b|\bwatch out\b/i },
  { name: 'sees invisible', re: /\bsees? (?:through )?(?:[\w/]+,? (?:and |or )?){0,4}?(?:invis\w*|sneak|hide)\b|\bsee[- ]invis\w*\b/i }
]

/** A shape counts unless a negation stands right before it ("will not attack", "non-KoS"). */
const NEGATED_BEFORE_RE = /\b(?:not|non|never|no longer|cannot|won't|isn't|aren't|doesn't|don't|do not)\W+(?:\w+\W+){0,2}$/i
/** "If KOS, get an invis": a condition the player may be in, advice (questStepFacts.ts' rule). */
const CONDITION_RE = /\bif\b[^.,;]{0,24}\b(?:are )?(?:kos|kill on sight)\b/i
const QUOTED_RE = /'[^']*'|"[^"]*"/g
/** The shapes whose own words are a negation: a negation before them is no reason to drop them. */
const NEGATIVE_SHAPES = new Set(['do not give', 'not while invisible', 'no reward', 'items lost'])

/** The shape a sentence states, or undefined. Quoted words (a say line, a mob's name) are not read. */
export function dangerShape(text: string): string | undefined {
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const bare = sentence.replace(QUOTED_RE, (q) => ' '.repeat(q.length))
    if (CONDITION_RE.test(bare)) continue
    for (const shape of DANGER_SHAPES) {
      const m = shape.re.exec(bare)
      if (!m) continue
      if (!NEGATIVE_SHAPES.has(shape.name) && NEGATED_BEFORE_RE.test(bare.slice(0, m.index))) continue
      return shape.name
    }
  }
  return undefined
}

/** NPC speech: first person outside quotes. */
const DIALOGUE_RE = /\b(?:I|I'm|I'll|I've|me|my)\b/
/** Words that carry content: three letters or more. */
const WORD_RE = /[A-Za-z]{3,}/g

export type WarnTriage = { kind: 'danger'; shape: string } | { kind: 'note' } | { kind: 'drop'; why: 'dialogue' | 'empty' }

/** What a `warn` text is: a danger (with its shape), a quiet note, or nothing to keep. */
export function triageWarn(text: string): WarnTriage {
  const shape = dangerShape(text)
  // "Beware" in an NPC's own mouth is the quest's text, not a warning to the player
  if (shape === 'beware' && DIALOGUE_RE.test(text.replace(QUOTED_RE, ' '))) return { kind: 'drop', why: 'dialogue' }
  if (shape !== undefined) return { kind: 'danger', shape }
  const bare = text.replace(QUOTED_RE, ' ')
  if (DIALOGUE_RE.test(bare)) return { kind: 'drop', why: 'dialogue' }
  if ((bare.match(WORD_RE) ?? []).length < 2) return { kind: 'drop', why: 'empty' }
  return { kind: 'note' }
}

/** One step with its `warn` triaged: kept, moved to (or joined onto) `note`, or dropped. */
export function withTriagedWarn<S extends { warn?: string; note?: string }>(s: S): S {
  if (s.warn === undefined) return s
  const t = triageWarn(s.warn)
  if (t.kind === 'danger') return s
  const { warn, ...rest } = s
  return (t.kind === 'note' ? { ...rest, note: joinNotes(rest.note, warn) } : rest) as S
}
