// lib/WikiTextView.tsx — a wiki page's text drawn in the app's own type and colours, for any tab that shows
// wiki text (owner, 2026-12-05: "reusable classes, methods, and modules so that we can have the same look
// and feel throughout our app"). It draws the blocks shared/wikiText/wikiTextBlocks.ts reads; it derives
// nothing. Pair it with WikiCredit (the attribution the wiki's licence asks for), always.
//
//   * Wiki links are words. A tab that already opens that kind of name in the app passes `renderLink` (the
//     Quests tab: a catalog quest opens its page, an item shows the item card); anything it does not
//     claim stays plain text, so no new kind of link is invented here.
//   * An outside link opens in the system browser, as every wiki link in the app does (`target=_blank`,
//     main's window-open handler), only when that handler would open it (wikiTextLinks.ts); any other
//     is its words with the site named after them.

import { type JSX, type ReactNode, memo } from 'react'
import { Box, Divider, Link, Typography } from '@mui/material'
import type { WikiBlock, WikiItem, WikiList, WikiRun } from '@shared/wikiText/wikiTextTypes'
import { wikiTextLinkSite, wikiTextOpenUrl } from '@shared/wikiText/wikiTextLinks'

export interface WikiTextViewProps {
  blocks: readonly WikiBlock[]
  /** a wiki link drawn as the tab's own in-app link, or undefined to leave it as words */
  renderLink?: (run: WikiRun) => ReactNode
  testId?: string
}

type LinkFn = WikiTextViewProps['renderLink']

const markSx = (r: WikiRun): Record<string, string> => ({
  ...(r.b === true ? { fontWeight: '600' } : {}),
  ...(r.i === true ? { fontStyle: 'italic' } : {}),
  ...(r.x === true ? { textDecoration: 'line-through' } : {})
})

const marked = (r: WikiRun): boolean => r.b === true || r.i === true || r.x === true

function Words({ r, children }: { r: WikiRun; children: ReactNode }): JSX.Element {
  return marked(r) ? <Box component="span" sx={markSx(r)}>{children}</Box> : <>{children}</>
}

function OutsideLink({ r }: { r: WikiRun }): JSX.Element {
  const href = wikiTextOpenUrl(r.url)
  if (href !== undefined) {
    return (
      <Link href={href} target="_blank" rel="noreferrer" color="secondary" data-testid="wiki-text-ext">
        {r.s}
      </Link>
    )
  }
  const site = wikiTextLinkSite(r.url)
  return (
    <span title={r.url}>
      {r.s}
      {site !== '' && r.s !== r.url && (
        <Box component="span" sx={{ color: 'text.secondary' }}>
          {` (${site})`}
        </Box>
      )}
    </span>
  )
}

function Run({ r, renderLink }: { r: WikiRun; renderLink: LinkFn }): JSX.Element {
  if (r.t === 'br') return <br />
  if (r.t === 'ext') return <Words r={r}><OutsideLink r={r} /></Words>
  const own = r.t === 'link' ? renderLink?.(r) : undefined
  return <Words r={r}>{own ?? r.s}</Words>
}

/** A run list as inline content (the runs never change order: keyed by place). */
export function WikiRuns({ runs, renderLink }: { runs: readonly WikiRun[]; renderLink?: LinkFn }): JSX.Element {
  return (
    <>
      {runs.map((r, n) => (
        <Run key={n} r={r} renderLink={renderLink} />
      ))}
    </>
  )
}

const HEADING: Readonly<Record<number, { variant: 'subtitle1' | 'subtitle2' | 'body2'; component: 'h3' | 'h4' | 'h5' }>> = {
  1: { variant: 'subtitle1', component: 'h3' },
  2: { variant: 'subtitle1', component: 'h3' },
  3: { variant: 'subtitle2', component: 'h4' }
}

function Item({ it, kind, renderLink }: { it: WikiItem; kind: WikiList['kind']; renderLink: LinkFn }): JSX.Element {
  const sub = it.sub.map((l, n) => <ListView key={n} list={l} renderLink={renderLink} />)
  if (kind !== 'dl') {
    return (
      <Box component="li" sx={it.runs.length === 0 ? { listStyle: 'none' } : {}}>
        <WikiRuns runs={it.runs} renderLink={renderLink} />
        {sub}
      </Box>
    )
  }
  // `;` a term (bold), `:` an indented line: on quest pages mostly an NPC's words, set off by a rule
  return (
    <Box sx={it.term === true ? { fontWeight: 600, mt: 0.5 } : { pl: 1.25, borderLeft: 2, borderColor: 'divider', my: 0.25 }}>
      <WikiRuns runs={it.runs} renderLink={renderLink} />
      {sub}
    </Box>
  )
}

function ListView({ list, renderLink }: { list: WikiList; renderLink: LinkFn }): JSX.Element {
  const items = list.items.map((it, n) => <Item key={n} it={it} kind={list.kind} renderLink={renderLink} />)
  if (list.kind === 'dl') return <Box sx={{ my: 0.5 }}>{items}</Box>
  return (
    <Box component={list.kind} sx={{ pl: 2.75, my: 0.5, '& > li': { my: 0.25 } }}>
      {items}
    </Box>
  )
}

const CELL = { border: 1, borderColor: 'divider', px: 0.75, py: 0.25, verticalAlign: 'top', textAlign: 'left' } as const

function TableView({ block, renderLink }: { block: Extract<WikiBlock, { k: 'table' }>; renderLink: LinkFn }): JSX.Element {
  return (
    <Box sx={{ overflowX: 'auto', my: 1 }}>
      <Box component="table" sx={{ borderCollapse: 'collapse', fontSize: 12 }}>
        {block.caption !== undefined && (
          <Box component="caption" sx={{ textAlign: 'left', color: 'text.secondary', pb: 0.5 }}>
            <WikiRuns runs={block.caption} renderLink={renderLink} />
          </Box>
        )}
        <tbody>
          {block.rows.map((row, r) => (
            <tr key={r}>
              {row.map((c, n) => (
                <Box key={n} component={c.head === true ? 'th' : 'td'} sx={c.head === true ? { ...CELL, fontWeight: 600, bgcolor: 'action.hover' } : CELL}>
                  <WikiRuns runs={c.runs} renderLink={renderLink} />
                </Box>
              ))}
            </tr>
          ))}
        </tbody>
      </Box>
    </Box>
  )
}

function BlockView({ b, renderLink }: { b: WikiBlock; renderLink: LinkFn }): JSX.Element {
  if (b.k === 'hr') return <Divider sx={{ my: 1.5 }} />
  if (b.k === 'list') return <ListView list={b.list} renderLink={renderLink} />
  if (b.k === 'table') return <TableView block={b} renderLink={renderLink} />
  if (b.k === 'h') {
    const h = HEADING[b.level] ?? { variant: 'body2', component: 'h5' }
    return (
      <Typography variant={h.variant} component={h.component} sx={{ fontWeight: 600, mt: 1.75, mb: 0.5 }}>
        <WikiRuns runs={b.runs} renderLink={renderLink} />
      </Typography>
    )
  }
  return (
    <Typography variant="body2" component="p" sx={{ my: 0.75 }}>
      <WikiRuns runs={b.runs} renderLink={renderLink} />
    </Typography>
  )
}

/** The blocks, top to bottom, in body2 type (the app's reading size). */
export const WikiTextView = memo(function WikiTextView({ blocks, renderLink, testId = 'wiki-text' }: WikiTextViewProps): JSX.Element {
  return (
    <Box data-testid={testId} sx={{ typography: 'body2', overflowWrap: 'anywhere', '& > :first-of-type': { mt: 0 } }}>
      {blocks.map((b, n) => (
        <BlockView key={n} b={b} renderLink={renderLink} />
      ))}
    </Box>
  )
})
