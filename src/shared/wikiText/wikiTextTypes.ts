// wikiText/wikiTextTypes.ts — the view model of a wiki page's text, as wikiTextBlocks.ts reads it from
// wikitext and lib/WikiTextView.tsx draws it. Any tab that shows wiki text uses this one model, so every
// such text looks the same (owner, 2026-12-05: "reusable classes, methods, and modules so that we can have
// the same look and feel throughout our app").

/** One stretch of inline text with its marks. `link` is a wiki link (`page` is its target title, never
 *  empty), `ext` an outside link (`url`), `br` a line break (`s` empty). */
export interface WikiRun {
  t: 'text' | 'link' | 'ext' | 'br'
  s: string
  page?: string
  url?: string
  /** bold */
  b?: true
  /** italic */
  i?: true
  /** struck through (the page's own <s>: often "no longer true") */
  x?: true
}

/** A list as the page nests it: `*` bullets, `#` numbers, `:` / `;` indents and terms. */
export interface WikiList {
  kind: 'ul' | 'ol' | 'dl'
  items: WikiItem[]
}

export interface WikiItem {
  runs: WikiRun[]
  /** a `;` line: a term, drawn bold */
  term?: true
  sub: WikiList[]
}

export interface WikiCell {
  runs: WikiRun[]
  head?: true
}

export type WikiBlock =
  | { k: 'h'; level: number; runs: WikiRun[] }
  | { k: 'p'; runs: WikiRun[] }
  | { k: 'list'; list: WikiList }
  | { k: 'table'; rows: WikiCell[][]; caption?: WikiRun[] }
  | { k: 'hr' }

export interface WikiTextOptions {
  /** a table whose opening line (`{| class=...`) matches is left out: a page header the screen already
   *  shows in its own words (the Quests tab's `questTopTable`) */
  skipTable?: RegExp
}
