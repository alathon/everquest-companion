// quests/QuestFoldCard.tsx — a card that folds, its choice remembered for every quest page and the plan
// (questViewPrefs.ts). Moved out of QuestFactCards.tsx so the Plan page's folds share its look (owner,
// relayed 2026-12-02, on the Plan page: "there is a BARRAGE of information here, can we clean this up
// somehow?"). The header is the disclosure button (aria-expanded, opening in place); beside the title
// a short summary says what is behind the fold; `folded` is drawn under the header only while the card
// is shut, for what must stay in sight (an unmet need).

import { type JSX, type ReactNode, useId } from 'react'
import { Box, ButtonBase, Typography } from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import type { QuestFactPanel } from '@shared/quests/questViewPrefs'
import { setQuestPanelOpen, useQuestViewPrefs } from './questViewPrefs'

/** The "Order matters" colours (the plan's warning box since the mockup). */
const WARNING = { bgcolor: '#3a2a17', borderColor: '#6b4a1f', color: '#f3d9ae' } as const
const PAPER = { bgcolor: 'background.paper', borderColor: 'divider' } as const

export interface QuestFoldCardProps {
  panel: QuestFactPanel
  title: string
  /** what is behind the fold, beside the title; nothing when empty */
  summary?: ReactNode
  /** the summary's colour (the needs mark's when a need is not met) */
  summaryColor?: string
  /** small words at the right of an open header */
  aside?: string
  /** drawn under the header while folded only */
  folded?: ReactNode
  tone?: 'paper' | 'warning'
  /** a slimmer header (the Plan page's folds sit above the graph) */
  dense?: boolean
  testId: string
  /** extra data-* attributes on the card, for tests */
  data?: Record<string, string>
  children: ReactNode
}

type HeaderProps = Pick<QuestFoldCardProps, 'panel' | 'title' | 'summary' | 'aside' | 'testId'> & { open: boolean; body: string; summaryColor: string; warning: boolean; pad: { px: number; py: number } }

/** The disclosure button: the chevron, the title, the summary, and the aside while open. */
function Header({ panel, title, summary, aside, testId, open, body, summaryColor, warning, pad }: HeaderProps): JSX.Element {
  const hasSummary = summary !== undefined && summary !== ''
  return (
    <ButtonBase
      onClick={() => setQuestPanelOpen(panel, !open)}
      aria-expanded={open}
      aria-controls={body}
      data-testid={`${testId}-toggle`}
      sx={{ width: '100%', justifyContent: 'flex-start', gap: 0.75, ...pad, borderRadius: 2, font: 'inherit', textAlign: 'left', '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } }}
    >
      <ExpandMoreIcon fontSize="small" sx={{ color: warning ? 'inherit' : 'text.secondary', transform: open ? 'none' : 'rotate(-90deg)', transition: 'transform 120ms', flexShrink: 0 }} />
      <Box component="span" sx={{ flexShrink: 0 }}>{title}</Box>
      {hasSummary && (
        <Box component="span" data-testid={`${testId}-summary`} sx={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.5, fontWeight: 400, color: summaryColor }}>
          {'· '}
          {summary}
        </Box>
      )}
      {open && aside !== undefined && (
        <Typography component="span" variant="caption" sx={{ color: 'text.secondary', ml: 'auto', fontWeight: 400 }}>
          {aside}
        </Typography>
      )}
    </ButtonBase>
  )
}

/** Paddings and size, normal and dense. */
const SIZES = {
  normal: { pad: { px: 1.75, py: 1.1 }, foldedPb: 1.1, bodyPb: 1.5, font: {} },
  dense: { pad: { px: 1.5, py: 0.6 }, foldedPb: 0.75, bodyPb: 1, font: { fontSize: 13 } }
} as const

const dataAttrs = (data: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(data).map(([k, v]) => [`data-${k}`, v]))

export function QuestFoldCard({ panel, title, summary, summaryColor = 'text.secondary', aside, folded, tone = 'paper', dense = false, testId, data = {}, children }: QuestFoldCardProps): JSX.Element {
  const open = useQuestViewPrefs().open[panel]
  const body = useId()
  const z = SIZES[dense ? 'dense' : 'normal']
  const warning = tone === 'warning'
  return (
    <Box data-testid={testId} data-open={open ? 'true' : 'false'} {...dataAttrs(data)} sx={{ ...(warning ? WARNING : PAPER), border: 1, borderRadius: 2, minWidth: 0 }}>
      <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 600, m: 0, ...z.font }}>
        <Header panel={panel} title={title} summary={summary} aside={aside} testId={testId} open={open} body={body} summaryColor={summaryColor} warning={warning} pad={z.pad} />
      </Typography>
      {!open && folded !== undefined && <Box sx={{ px: z.pad.px, pb: z.foldedPb, mt: -0.25 }}>{folded}</Box>}
      {open && (
        <Box id={body} sx={{ px: z.pad.px, pb: z.bodyPb }}>
          {children}
        </Box>
      )}
    </Box>
  )
}
