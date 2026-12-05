// wikiText/wikiTextInline.ts — one line of wikitext as runs (wikiTextTypes.ts): bold and italic quotes, wiki
// links (with the wiki's link trail: `[[Shark]]s`), outside links, bare URLs, line breaks, the HTML marks
// pages use (`<b>`, `<i>`, `<s>`; layout tags are dropped, an unknown tag such as `<cough>` is shown as
// written, as the wiki shows it) and entities. Quotes reset at the end of the line, as on the wiki.

import { restoreLiteral } from './wikiTextPrepass'
import type { WikiRun } from './wikiTextTypes'

const ENTITIES: Readonly<Record<string, string>> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", mdash: '\u2014', ndash: '\u2013', hellip: '…',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', times: '×', deg: '°', middot: '·', bull: '•',
  rarr: '→', larr: '←', laquo: '«', raquo: '»', copy: '©', reg: '®', trade: '™', frac12: '½'
}

/** Tags that only lay text out: dropped, their text kept. */
const LAYOUT = new Set(['span', 'small', 'big', 'sup', 'sub', 'font', 'u', 'ins', 'code', 'tt', 'abbr', 'mark', 'kbd', 'var', 'samp', 'div', 'center', 'p'])
const MARK_OF: Readonly<Record<string, 'b' | 'i' | 'x'>> = { b: 'b', strong: 'b', i: 'i', em: 'i', s: 'x', del: 'x', strike: 'x' }
/** Wiki links into these namespaces are not pages a reader would follow: their label is plain text. */
const NOT_A_PAGE = /^(?:category|template|help|user|user talk|talk|special|mediawiki|file|image|media)\s*:/i

const URL_RE = /^https?:\/\/[^\s<>[\]"'{}|]+/
const EXT_RE = /^\[(https?:\/\/[^\s\]]+)(?:\s+([^\]]*))?\]/
const TAG_RE = /^<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^<>]*?(\/?)>/
const ENTITY_RE = /^&(#\d{1,7}|#x[0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]{1,8});/

function decodeEntity(name: string): string | undefined {
  if (name.startsWith('#x') || name.startsWith('#X')) return String.fromCodePoint(Number.parseInt(name.slice(2), 16))
  if (name.startsWith('#')) return String.fromCodePoint(Number.parseInt(name.slice(1), 10))
  return ENTITIES[name]
}

/** A label as plain words: quotes and tags dropped, entities read, whitespace folded. */
export function plainLabel(s: string): string {
  return restoreLiteral(s.replace(/'{2,}/g, '').replace(/<[^<>]*>/g, '').replace(/&([#\w]+);/g, (m, n: string) => decodeEntity(n) ?? m))
    .replace(/\s+/g, ' ')
    .trim()
}

/** Builds runs, merging neighbours with the same marks. */
class Runs {
  readonly out: WikiRun[] = []
  private quoteB = false
  private quoteI = false
  private readonly html = { b: 0, i: 0, x: 0 }

  private marks(): Pick<WikiRun, 'b' | 'i' | 'x'> {
    return {
      ...(this.quoteB || this.html.b > 0 ? { b: true as const } : {}),
      ...(this.quoteI || this.html.i > 0 ? { i: true as const } : {}),
      ...(this.html.x > 0 ? { x: true as const } : {})
    }
  }

  text(s: string): void {
    if (s === '') return
    const m = this.marks()
    const last = this.out.at(-1)
    if (last?.t === 'text' && last.b === m.b && last.i === m.i && last.x === m.x) last.s += s
    else this.out.push({ t: 'text', s, ...m })
  }

  link(s: string, page: string): void {
    this.out.push({ t: 'link', s, page, ...this.marks() })
  }

  ext(s: string, url: string): void {
    this.out.push({ t: 'ext', s, url, ...this.marks() })
  }

  br(): void {
    this.out.push({ t: 'br', s: '' })
  }

  /** `n` apostrophes: 2 italic, 3 bold, 5 both; 4 is one literal and bold, more than 5 the extra are literal. */
  quotes(n: number): void {
    if (n === 4 || n > 5) this.text("'".repeat(n === 4 ? 1 : n - 5))
    if (n === 2 || n >= 5) this.quoteI = !this.quoteI
    if (n === 3 || n === 4 || n >= 5) this.quoteB = !this.quoteB
  }

  tag(name: string, close: boolean): void {
    const mark = MARK_OF[name]
    if (mark !== undefined) this.html[mark] = Math.max(0, this.html[mark] + (close ? -1 : 1))
  }
}

/** The page a `[[...]]` names, or undefined for a link to a section of this page or to a namespace. */
export function linkPage(target: string): string | undefined {
  const t = target.replace(/_/g, ' ').replace(/^\s*:/, '').replace(/\s+/g, ' ').trim()
  const page = t.split('#')[0]?.trim() ?? ''
  if (page === '' || NOT_A_PAGE.test(page)) return undefined
  return page.charAt(0).toUpperCase() + page.slice(1)
}

/** `[[Target|Label]]trail` at `at`: the index after it, or -1 when it is not a closed link. */
function readLink(s: string, at: number, runs: Runs): number {
  const end = s.indexOf(']]', at + 2)
  if (end < 0) return -1
  const body = s.slice(at + 2, end)
  if (body.includes('[[')) return -1
  const bar = body.indexOf('|')
  const target = bar < 0 ? body : body.slice(0, bar)
  const trail = /^[a-z]+/.exec(s.slice(end + 2))?.[0] ?? ''
  let label = bar < 0 ? target.replace(/^\s*:/, '') : body.slice(bar + 1)
  // the pipe trick, `[[Page (thing)|]]`: the title without its bracket
  if (bar >= 0 && label.trim() === '') label = target.replace(/\s*\([^)]*\)\s*$/, '')
  const words = plainLabel(label + trail)
  const page = linkPage(target)
  if (page === undefined) runs.text(words)
  else runs.link(words === '' ? page : words, page)
  return end + 2 + trail.length
}

/** `[url label]` at `at`: the index after it, or -1. */
function readExt(s: string, at: number, runs: Runs): number {
  const m = EXT_RE.exec(s.slice(at))
  if (m === null) return -1
  const url = m[1] ?? ''
  const label = plainLabel(m[2] ?? '')
  runs.ext(label === '' ? url : label, url)
  return at + m[0].length
}

function readTag(s: string, at: number, runs: Runs): number {
  const m = TAG_RE.exec(s.slice(at))
  if (m === null) return -1
  const name = (m[2] ?? '').toLowerCase()
  if (name === 'br') runs.br()
  else if (MARK_OF[name] !== undefined) runs.tag(name, m[1] === '/')
  else if (!LAYOUT.has(name)) return -1
  return at + m[0].length
}

function readUrl(s: string, at: number, runs: Runs): number {
  const m = URL_RE.exec(s.slice(at))
  if (m === null) return -1
  const url = m[0].replace(/[.,;:!?)]+$/, '')
  runs.ext(url, url)
  return at + url.length
}

function readEntity(s: string, at: number, runs: Runs): number {
  const m = ENTITY_RE.exec(s.slice(at))
  const ch = m === null ? undefined : decodeEntity(m[1] ?? '')
  if (m === null || ch === undefined) return -1
  runs.text(ch)
  return at + m[0].length
}

/** The reader for the character at `at`, or -1 to take it as text. */
function readAt(s: string, at: number, runs: Runs): number {
  const c = s[at]
  if (c === '[') return s[at + 1] === '[' ? readLink(s, at, runs) : readExt(s, at, runs)
  if (c === '<') return readTag(s, at, runs)
  if (c === '&') return readEntity(s, at, runs)
  if (c === 'h' && (s.startsWith('http://', at) || s.startsWith('https://', at))) return readUrl(s, at, runs)
  if (c === "'" && s[at + 1] === "'") {
    let n = 2
    while (s[at + n] === "'") n++
    runs.quotes(n)
    return at + n
  }
  return -1
}

/** A character that may start a token (a link, a tag, an entity, a URL, quotes). */
const MAY_START = new Set(['[', '<', '&', 'h', "'"])

/** One line's runs; whitespace folded, `<nowiki>` text restored. Plain text is handed over before each
 *  token is tried, under the marks it was written under (`Runs.text` merges neighbours, so a token that
 *  turns out to be plain text splits nothing). */
export function wikiTextInline(line: string): WikiRun[] {
  const runs = new Runs()
  let plain = ''
  let i = 0
  while (i < line.length) {
    const c = line[i] ?? ''
    if (MAY_START.has(c)) {
      runs.text(plain)
      plain = ''
      const next = readAt(line, i, runs)
      if (next >= 0) {
        i = next
        continue
      }
    }
    plain += c
    i++
  }
  runs.text(plain)
  return tidy(runs.out)
}

/** Whitespace folded and `<nowiki>` stand-ins restored in every run. */
function tidy(runs: WikiRun[]): WikiRun[] {
  const out: WikiRun[] = []
  for (const r of runs) {
    const s = r.t === 'br' ? '' : restoreLiteral(r.s).replace(/\s+/g, ' ')
    if (r.t !== 'br' && s === '') continue
    out.push({ ...r, s })
  }
  return out
}
