// shared/gapDropsFromMerge.ts — lines added to an item page's `|dropsfrom` as the page stands on the
// wiki, for the review before pasting (owner, 2026-12-05: "sure", to an Update row for a known item
// whose page lacks its giver, "shown as a reviewable diff"; gapGiftUpdates.ts, GiftCopyDialog.tsx).
//
// ONLY ADDS. A line whose subject the field already links is left out (`already`). A zone the field
// already heads takes the new bullets at the end of its block; a zone it lacks gets a new block at the
// field's end, in the wiki's layout (WIKI.md, "Item handed out by an NPC"): the zone line, a blank
// line, the bullets. A page with no `|dropsfrom` gets the field before the template closes. Every
// other character of the page stays as it was, so the diff shows only what was added.

import { templateFieldSpans } from './gapPageMerge'
import { wikiZoneLink } from './gapWikiZone'
import { hasItemTemplate } from './wikiTemplates'

/** One line for the field: its zone ('' for none) and that zone's line as written, the page it links, and the bullet as written. */
export interface DropsLine {
  zone: string
  heading?: string
  subject: string
  line: string
}

export type DropsMerge = { kind: 'merged'; text: string; added: string[]; already: string[] } | { kind: 'noTemplate' }

const LINK = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/
const LINKS = new RegExp(LINK.source, 'g')

const folded = (s: string): string => s.replace(/_/g, ' ').toLowerCase().replace(/\s+/g, ' ').trim()

/** Every link's target and label in a text, folded. */
function linkNames(text: string): Set<string> {
  const out = new Set<string>()
  for (const m of text.matchAll(LINKS)) {
    out.add(folded(m[1]))
    if (m[2] !== undefined) out.add(folded(m[2]))
  }
  return out
}

/**
 * The lines of a `|dropsfrom = ...` text as the row's Copy writes it (gapDropsFromUpdates.ts
 * `zoneBlocks`): a zone line, then its bullets, each linking its subject first.
 */
export function draftDropsLines(text: string): DropsLine[] {
  const out: DropsLine[] = []
  let zone: { name: string; heading: string } | undefined
  for (const raw of text.replace(/^\s*\|\s*dropsfrom\s*=/i, '').split('\n')) {
    const line = raw.trim()
    const link = LINK.exec(line)
    if (link === null) continue
    if (!line.startsWith('*')) zone = { name: (link[2] ?? link[1]).trim(), heading: line }
    else out.push({ zone: zone?.name ?? '', ...(zone === undefined ? {} : { heading: zone.heading }), subject: link[1].trim(), line })
  }
  return out
}

/** The names a zone heading may carry: the zone, and the link written for it (`[[Cazic Thule (Zone)|Cazic Thule]]`). */
const zoneNames = (w: DropsLine): Set<string> => new Set([folded(w.zone), ...linkNames(w.heading ?? wikiZoneLink(w.zone))])

const isBullet = (line: string): boolean => line.trimStart().startsWith('*')

/** The line index of the field's heading for this line's zone, or -1. */
function headingOf(lines: readonly string[], w: DropsLine): number {
  const want = zoneNames(w)
  return lines.findIndex((l) => l.trim() !== '' && !isBullet(l) && [...linkNames(l)].some((n) => want.has(n)))
}

/** Where a new bullet under the heading at `h` goes: after the block's last bullet, else after the heading. */
function blockEnd(lines: readonly string[], h: number): number {
  let last = h
  for (let i = h + 1; i < lines.length; i++) {
    if (isBullet(lines[i])) last = i
    else if (lines[i].trim() !== '') break
  }
  return last
}

/** The new zones' blocks, zones A to Z, each its zone line, a blank line, its bullets. */
function newBlocks(byZone: ReadonlyMap<string, DropsLine[]>): string {
  return [...byZone.keys()]
    .sort((a, b) => a.localeCompare(b))
    .map((z) => {
      const ws = byZone.get(z) ?? []
      const bullets = ws.map((w) => w.line).join('\n')
      return z === '' ? bullets : `${ws[0]?.heading ?? wikiZoneLink(z)}\n\n${bullets}`
    })
    .join('\n\n')
}

/** The field's value with the lines added: bullets under headings it has, new blocks at its end. */
function mergedValue(value: string, wanted: readonly DropsLine[]): string {
  const body = value.trimEnd()
  const tail = value.slice(body.length)
  const lines = body.split('\n')
  const fresh = new Map<string, DropsLine[]>()
  // Inserted from the bottom up, so earlier indexes hold.
  const inserts: { at: number; line: string }[] = []
  for (const w of wanted) {
    const h = w.zone === '' ? -1 : headingOf(lines, w)
    if (h >= 0) inserts.push({ at: blockEnd(lines, h), line: w.line })
    else fresh.set(w.zone, [...(fresh.get(w.zone) ?? []), w])
  }
  for (const ins of inserts.sort((a, b) => b.at - a.at)) lines.splice(ins.at + 1, 0, ins.line)
  const blocks = newBlocks(fresh)
  const joined = lines.join('\n')
  if (joined.trim() === '') return ` \n\n${blocks}\n${tail.includes('\n') ? '' : tail}`
  return `${joined}${blocks === '' ? '' : `\n\n${blocks}`}${tail === '' ? '\n' : tail}`
}

/** The page with these lines added to its item template's `|dropsfrom`; what it already linked left out. */
export function mergeDropsFrom(page: string, lines: readonly DropsLine[]): DropsMerge {
  if (!hasItemTemplate(page)) return { kind: 'noTemplate' }
  const spans = templateFieldSpans(page)
  const field = spans.find((s) => s.field.toLowerCase() === 'dropsfrom')
  const has = linkNames(field === undefined ? '' : page.slice(field.start, field.end))
  const already = lines.filter((l) => has.has(folded(l.subject))).map((l) => l.line)
  const wanted = lines.filter((l) => !has.has(folded(l.subject)))
  if (wanted.length === 0) return { kind: 'merged', text: page, added: [], already }
  const added = wanted.map((l) => l.line)
  if (field !== undefined) {
    const value = mergedValue(page.slice(field.start, field.end), wanted)
    return { kind: 'merged', text: `${page.slice(0, field.start)}${value}${page.slice(field.end)}`, added, already }
  }
  // No field: one before the template closes (the last field's value runs to its `}}`).
  const last = spans.at(-1)
  if (last === undefined || !page.startsWith('}}', last.end)) return { kind: 'noTemplate' }
  const lead = page.slice(0, last.end).endsWith('\n') ? '' : '\n'
  return { kind: 'merged', text: `${page.slice(0, last.end)}${lead}|dropsfrom =${mergedValue('', wanted)}${page.slice(last.end)}`, added, already }
}
