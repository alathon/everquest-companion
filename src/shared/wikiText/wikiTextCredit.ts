// wikiText/wikiTextCredit.ts — the credit every piece of wiki text carries on screen (lib/WikiCredit.tsx
// draws it): the page title linking to the page, the revision shown, "eqlwiki contributors" linking to the
// page's history, the licence linking to its deed, and a note that the text was converted for display.
// That is what the wiki's licence asks of a reuse (CC BY-SA 4.0: title, author, source, licence, and a
// note of any change; EQLWiki:About asks for the credit "EverQuest Legends Wiki"). The shown text stays
// under that licence; the app's own code licence does not cover it (licenses/LICENSING.md).

import { EQLWIKI_TEXT_LICENCE, wikiHistoryUrl, wikiPageUrl, wikiRevisionUrl } from '../wiki'

/** What a credit line says when the screen gives no note of its own. */
export const WIKI_TEXT_CHANGED = 'Converted from wikitext for display: images and wiki templates are left out, tables and lists simplified.'

export interface WikiTextCredit {
  title: string
  /** the page as it reads today */
  pageUrl?: string
  /** the revision the shown text is, and the page as it read then */
  rev?: number
  revUrl?: string
  /** who wrote it */
  historyUrl?: string
  licence: typeof EQLWIKI_TEXT_LICENCE
  /** how the shown text differs from the page */
  changed: string
}

export function wikiTextCredit(title: string, rev?: number, changed: string = WIKI_TEXT_CHANGED): WikiTextCredit {
  const pageUrl = wikiPageUrl(title)
  const revUrl = wikiRevisionUrl(rev)
  const historyUrl = wikiHistoryUrl(title)
  return {
    title: title.trim(),
    ...(pageUrl === undefined ? {} : { pageUrl }),
    ...(revUrl === undefined || rev === undefined ? {} : { rev, revUrl }),
    ...(historyUrl === undefined ? {} : { historyUrl }),
    licence: EQLWIKI_TEXT_LICENCE,
    changed
  }
}
