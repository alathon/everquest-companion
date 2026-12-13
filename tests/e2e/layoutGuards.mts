/**
 * NO WORD IS EVER BROKEN ACROSS LINES (owner, 2026-12-12, on a Best in slot card whose Next best names
 * broke letter by letter, "Shiss / ar / Fangs": "we need to make sure this type of thing NEVER happens
 * again!").
 *
 * The class of bug: a text column squeezed to a few characters by its row (`flex: 1, minWidth: 0`)
 * with `overflowWrap: 'anywhere'` (or `wordBreak: 'break-all'`) breaks words mid-word instead of
 * at spaces. This guard asks the page itself: for every visible text node under a root, every word
 * (two or more letters; split on whitespace, hyphens, slashes and explicit break points) is put in
 * a DOM Range, and its line boxes (`getClientRects`) must all sit on one line. Any word drawn on two
 * lines is reported with its element's `data-testid` path.
 *
 * Not judged: monospace text (file paths, log lines, the macro text, where `break-all` is the
 * point), and a long path or URL-like word (one containing `/ \ : .` and over 25 characters).
 *
 * The page does no named helpers: the test loader wraps them in `__name`, which the page does not
 * have (BRANCH_NOTES, e2e traps). Run from any spec that has a screen open:
 * `await expectNoBrokenWords(page, '[data-testid="bis-view"]', 'Best in slot cards')`.
 */
import type { Page } from 'playwright-core'
import { check } from './appHarness.mjs'

export interface BrokenWord {
  word: string
  /** the nearest `data-testid` up the tree, with the element's tag: `bis-next-row > span` */
  where: string
  /** how many lines the word was drawn on */
  lines: number
}

export interface BrokenWordOpts {
  /** the most words to judge (a huge table); default 30,000 */
  maxWords?: number
  /** vertical slack between two line boxes of one line, px; default 2 */
  slack?: number
}

/** A word: a run between spaces, hyphens and dashes, slashes, zero-width spaces and soft hyphens (all real break points). */
const WORD = '[^\\s\\-\\u2010-\\u2014/\\u200b\\u00ad]+'
/** Fonts whose text is a path, a log line or code, where breaking anywhere is the point. */
const MONO = 'monospace|consolas|cascadia mono|courier|menlo'

interface Seen {
  word: string
  where: string
  tops: number[]
}

/** How many lines a word's line boxes sit on, boxes within `slack` px of each other counted as one. */
export function linesOf(tops: readonly number[], slack: number): number {
  const sorted = [...tops].sort((a, b) => a - b)
  return sorted.reduce((n, t, i) => (i > 0 && t - sorted[i - 1] > slack ? n + 1 : n), 1)
}

/**
 * Every word under `root` (all its matches) with its line boxes, when it has more than one. The page only reads
 * (no named helpers: the test loader wraps them in `__name`); the judging is `linesOf`, here.
 */
function wordBoxes(page: Page, root: string, maxWords: number): Promise<{ judged: number; seen: Seen[] }> {
  return page.evaluate(
    ({ root, maxWords, wordRe, monoRe }) => {
      const nodes: Text[] = []
      for (const top of Array.from(document.querySelectorAll(root))) {
        const walker = document.createTreeWalker(top, NodeFilter.SHOW_TEXT)
        for (let n = walker.nextNode(); n !== null; n = walker.nextNode()) nodes.push(n as Text)
      }
      const mono = new RegExp(monoRe)
      const judged = nodes.filter((n) => {
        const el = n.parentElement
        if (el === null || (n.nodeValue ?? '').trim().length < 2 || el.getClientRects().length === 0) return false
        const s = getComputedStyle(el)
        return s.visibility !== 'hidden' && !mono.test(s.fontFamily.toLowerCase())
      })
      const words = judged
        .flatMap((n) => Array.from((n.nodeValue ?? '').matchAll(new RegExp(wordRe, 'g'))).map((m) => ({ n, at: m.index ?? 0, word: m[0] })))
        .filter((w) => (w.word.match(/\p{L}/gu) ?? []).length >= 2 && !(w.word.length > 25 && /[\\:.]/.test(w.word)))
        .slice(0, maxWords)
      const seen = words
        .map((w) => {
          const range = document.createRange()
          range.setStart(w.n, w.at)
          range.setEnd(w.n, w.at + w.word.length)
          const tops = Array.from(range.getClientRects()).filter((r) => r.width >= 1 && r.height >= 1).map((r) => r.top)
          const el = w.n.parentElement
          const tagged = el?.closest('[data-testid]') ?? null
          const id = tagged?.getAttribute('data-testid') ?? '(no testid)'
          return { word: w.word, where: tagged === el ? id : `${id} > ${el?.tagName.toLowerCase() ?? '?'}`, tops }
        })
        .filter((w) => w.tops.length > 1)
      return { judged: words.length, seen }
    },
    { root, maxWords, wordRe: WORD, monoRe: MONO }
  )
}

/** Every word under `root` (all its matches) drawn on more than one line, and how many words were judged. */
export async function findBrokenWords(page: Page, root: string, opts: BrokenWordOpts = {}): Promise<{ judged: number; broken: BrokenWord[] }> {
  const slack = opts.slack ?? 2
  const { judged, seen } = await wordBoxes(page, root, opts.maxWords ?? 30_000)
  return { judged, broken: seen.map((w) => ({ word: w.word, where: w.where, lines: linesOf(w.tops, slack) })).filter((w) => w.lines > 1) }
}

/**
 * A check that no word under `root` breaks across lines; the broken ones go in the failure's detail. A root with no
 * words at all fails too: a guard that judged nothing proves nothing.
 */
export async function expectNoBrokenWords(page: Page, root: string, label: string, opts: BrokenWordOpts = {}): Promise<BrokenWord[]> {
  const { judged, broken } = await findBrokenWords(page, root, opts)
  const listed = broken.slice(0, 12).map((b) => `"${b.word}" in ${b.where} (${String(b.lines)} lines)`)
  const more = broken.length > 12 ? [`${String(broken.length - 12)} more`] : []
  const detail = broken.length === 0 ? `${String(judged)} words judged` : [...listed, ...more].join('; ')
  check(`[${label}] no word breaks across lines`, judged > 0 && broken.length === 0, detail)
  return broken
}
