/**
 * The part of a quest page a reader subagent needs (plan D18, small inputs): the infobox and the
 * instruction sections (Walkthrough, Checklist, and the part sections pages write under or beside
 * them), Notes only when a need signal points there; reward sections, link lists, navboxes,
 * category lines, file links, reward item boxes, era banners and comments dropped. PURE.
 * Validation (questReviewValidate.ts) always reads the WHOLE page, never this.
 */
import { splitSections } from './questPage'
import type { WikiSection } from './questPage'

export interface Trimmed {
  text: string
  bytes: number
  fullBytes: number
}

export const WALKTHROUGH_RE = /walkthrough/i
export const NOTES_RE = /^(?:notes?|tips|hints?|additional (?:notes|info(?:rmation)?))$/i
const INFOBOX_RE = /\{\|[^\n]*questTopTable[^\n]*\n[\s\S]*?\n\|\}/i
/** Sections no step lives in: rewards (unless also the walkthrough), link lists, background. */
const DROP_SECTION_RE = /^(?!.*\bwalkthrough\b).*\b(?:rewards?|see also|gallery|external links?|references|navigation|related (?:quests?|items?)|trivia|history|lore|background|screenshots?)\b/i

export interface PageSections {
  /** the lead without its infobox */
  lead: string
  infobox: string
  body: WikiSection[]
  notes: WikiSection[]
  hasWalkthrough: boolean
}

export function pageSections(wikitext: string): PageSections {
  const { lead, sections } = splitSections(wikitext)
  const infobox = INFOBOX_RE.exec(lead)?.[0] ?? ''
  const notes = sections.filter((s) => NOTES_RE.test(s.heading.trim()))
  const body = sections.filter((s) => !DROP_SECTION_RE.test(s.heading) && !NOTES_RE.test(s.heading.trim()))
  return { lead: infobox ? lead.replace(infobox, '') : lead, infobox, body, notes, hasWalkthrough: sections.some((s) => WALKTHROUGH_RE.test(s.heading)) }
}

export function cleanWikitext(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\[\[\s*(?:file|image)\s*:[^[\]]*(?:\[\[[^\]]*\]\][^[\]]*)*\]\]/gi, '')
    .replace(/\[\[\s*category\s*:[^\]]*\]\]/gi, '')
    .replace(/\{\{\s*:[^{}]*\}\}/g, '')
    .replace(/\{\{[^{}|]*(?:navbox|nav\b|era\b)[^{}]*\}\}/gi, '')
    .replace(/\{\{\s*gear set\s*\|[^{}]*\}\}/gi, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const render = (s: WikiSection): string => `== ${s.heading} ==\n${cleanWikitext(s.text)}`

export function trimForReader(wikitext: string, withNotes: boolean): Trimmed {
  const p = pageSections(wikitext)
  const parts = [p.infobox, cleanWikitext(p.lead), ...p.body.map(render), ...(withNotes ? p.notes.map(render) : [])]
  const text = parts.filter((x) => x.trim() !== '').join('\n\n') + '\n'
  return { text, bytes: Buffer.byteLength(text), fullBytes: Buffer.byteLength(wikitext) }
}
