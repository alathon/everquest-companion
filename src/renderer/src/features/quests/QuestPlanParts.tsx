// quests/QuestPlanParts.tsx — the plan page's own pieces (the mockup's `planPage`): the quest chips with
// their colour and a remove button, the four totals, the "Order matters" box, and the "Still to get"
// table (item, need, have with where the count came from, where, which quests), with one line under it
// about the inventory export (plan D25: said once, never per row).

import { questGoneMark, type QuestGoneMark } from '@shared/quests/questBrowse'
import type { JSX } from 'react'
import { Box, IconButton, Stack, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import type { QuestConflict, QuestPlanStats, QuestStillToGetRow } from '@shared/quests/questPlan'
import type { QuestEvidence } from '@shared/quests/types'
import { questExportLine } from '@shared/quests/questHeld'
import type { QuestTabData } from './questData'
import { planColor, type QuestColors } from './questColors'
import { questDay, questHeldWords } from './questHeldUi'
import { QuestStartOver } from './QuestStartOver'
import { useQuestStepView } from './questStepContext'
import { PlanDotRow } from './QuestStepsParts'
import { NameLink, QuestItemButton } from './questUi'

const dim = { color: 'text.secondary', fontSize: 12 }

export interface QuestPlanChipsProps {
  /** every page the plan holds, known or not */
  pages: readonly string[]
  /** the pages the catalog knows, in plan order: their index is their colour */
  known: readonly string[]
  data: QuestTabData
  colors: QuestColors
  onOpen: (page: string) => void
  onRemove: (page: string) => void
  onStartOver: (page: string) => void
}

/** A planned quest the wiki marks for deletion keeps its place in the plan, marked. */
function PlanGoneMark({ mark }: { mark: QuestGoneMark | undefined }): JSX.Element | null {
  if (mark === undefined) return null
  return (
    <Box component="span" data-testid="quest-plan-not-in-game" title={mark.hover} sx={{ color: 'warning.main', fontSize: 11 }}>
      {mark.label}
    </Box>
  )
}

export function QuestPlanChips({ pages, known, data, colors, onOpen, onRemove, onStartOver }: QuestPlanChipsProps): JSX.Element {
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', my: 1.25 }}>
      {pages.map((page) => {
        const i = known.indexOf(page)
        const name = data.byPage.get(page)?.name ?? page
        return (
          <Box key={page} data-testid="quest-plan-chip" data-page={page} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, border: 1, borderColor: 'divider', borderRadius: 3.5, pl: 1.25, pr: 0.5, py: '2px', fontSize: 13 }}>
            {i >= 0 && <Box component="i" aria-hidden sx={{ width: 10, height: 10, borderRadius: '50%', display: 'inline-block', bgcolor: planColor(colors, i) }} />}
            <NameLink text={name} onOpen={i >= 0 ? () => onOpen(page) : undefined} />
            {i < 0 && <Box component="span" sx={dim}>no longer in the quest data</Box>}
            <PlanGoneMark mark={questGoneMark(data.details[page])} />
            {i >= 0 && <QuestStartOver name={name} compact onConfirm={() => onStartOver(page)} />}
            <IconButton size="small" onClick={() => onRemove(page)} aria-label={`Remove ${name} from the plan`} data-testid="quest-plan-remove" sx={{ width: 22, height: 22, '&:hover': { color: 'error.main' } }}>
              <CloseIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Box>
        )
      })}
    </Stack>
  )
}

function Stat({ big, label, id }: { big: string; label: string; id: string }): JSX.Element {
  return (
    <Box data-testid="quest-plan-stat" data-stat={id} sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 2, px: 1.5, py: 1 }}>
      <Box sx={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{big}</Box>
      <Box sx={dim}>{label}</Box>
    </Box>
  )
}

export function QuestPlanStatCards({ stats }: { stats: QuestPlanStats }): JSX.Element {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 1, my: 1 }}>
      <Stat id="steps" big={`${String(stats.stepsDone)}/${String(stats.stepsTotal)}`} label="steps done" />
      <Stat id="items" big={String(stats.itemsToGet)} label={`items still to get (${String(stats.itemKinds)} ${stats.itemKinds === 1 ? 'kind' : 'kinds'})`} />
      <Stat id="shared" big={String(stats.shared)} label="steps that serve 2+ quests" />
      <Stat id="zones" big={String(stats.zonesToVisit.length)} label="zones still to visit" />
    </Box>
  )
}

export function QuestPlanConflicts({ conflicts }: { conflicts: readonly QuestConflict[] }): JSX.Element | null {
  if (conflicts.length === 0) return null
  return (
    <Box data-testid="quest-plan-conflicts" sx={{ bgcolor: '#3a2a17', border: 1, borderColor: '#6b4a1f', color: '#f3d9ae', borderRadius: 1.5, px: 1.5, py: 1, my: 1, fontSize: 13 }}>
      <b>Order matters</b>
      <Box component="ul" sx={{ m: '4px 0 0', pl: 2.25 }}>
        {conflicts.map((c) => (
          <li key={`${c.a}|${c.faction}|${c.b}`}>{c.text}</li>
        ))}
      </Box>
    </Box>
  )
}

export interface QuestStillToGetProps {
  rows: readonly QuestStillToGetRow[]
  /** the plan's pages (the For column); undefined on a quest page */
  plan?: readonly string[]
  data: QuestTabData
  colors: QuestColors
  onOpenItem: (name: string) => void
  /** "Still to get" on the plan, "Items needed" on a quest page */
  title?: string
  /** said when there are no rows */
  empty?: string
  testId?: string
}

const CELL = { px: 1, py: 0.5, borderBottom: 1, borderColor: 'divider', textAlign: 'left', verticalAlign: 'top' } as const

/** The Have cell: the count, and under it where it came from ("export, Dec 1" / "log"), the full words on hover. */
function HaveCell({ row, ev }: { row: QuestStillToGetRow; ev: QuestEvidence }): JSX.Element {
  const w = questHeldWords(row.item, row.have, ev)
  return (
    <Box component="td" title={w.caption === '' ? undefined : w.caption} data-testid="quest-still-have">
      {row.have}
      {w.tag !== '' && <Box sx={{ ...dim, fontSize: 11, lineHeight: '14px', whiteSpace: 'nowrap' }}>{w.tag}</Box>}
    </Box>
  )
}

/** The item table the plan ("Still to get") and a quest page ("Items needed") share. */
export function QuestStillToGet({ rows, plan, data, colors, onOpenItem, title = 'Still to get', empty = 'Nothing left to gather: every item is held or done.', testId = 'quest-still-to-get' }: QuestStillToGetProps): JSX.Element {
  const ev = useQuestStepView().evidence
  return (
    <Box component="details" open data-testid={testId} sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 2, px: 1.5, py: 1, my: 1.25 }}>
      <Box component="summary" sx={{ cursor: 'pointer', fontWeight: 600 }}>
        {title} ({rows.length})
      </Box>
      {rows.length === 0 ? (
        <Typography variant="body2" sx={{ ...dim, mt: 1 }}>{empty}</Typography>
      ) : (
        <Box sx={{ overflowX: 'auto' }}>
          <Box component="table" sx={{ borderCollapse: 'collapse', width: '100%', fontSize: 13, mt: 1, '& th': { ...CELL, color: 'text.secondary', fontWeight: 500 }, '& td': CELL }}>
            <thead>
              <tr>
                <th>Item</th>
                <th>Need</th>
                <th>Have</th>
                <th>Where</th>
                {plan !== undefined && <th>For</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <Box component="tr" key={r.key} data-testid="quest-still-row" data-key={r.key} sx={{ opacity: r.settled ? 0.6 : 1 }}>
                  <td>
                    <QuestItemButton name={r.item} info={data.items[r.item]} fromThisQuest={r.fromQuest} onOpen={onOpenItem} />
                  </td>
                  <td>{r.need}</td>
                  <HaveCell row={r} ev={ev} />
                  <Box component="td" sx={{ color: 'text.secondary' }}>{r.fromQuest ? 'An earlier step gives it' : r.where}</Box>
                  {plan !== undefined && (
                    <td>
                      <PlanDotRow qs={r.for} plan={plan} colors={colors} />
                    </td>
                  )}
                </Box>
              ))}
            </tbody>
          </Box>
          <Typography variant="caption" component="div" data-testid="quest-export-line" sx={{ ...dim, mt: 0.75 }}>
            {questExportLine(ev.inventory, questDay)}
          </Typography>
        </Box>
      )}
    </Box>
  )
}

/** "Also mentioned": items the page names but no step asks for. */
export function QuestAlsoMentioned({ names, data, onOpenItem }: { names: readonly string[]; data: QuestTabData; onOpenItem: (name: string) => void }): JSX.Element | null {
  if (names.length === 0) return null
  return (
    <Box data-testid="quest-also-mentioned" sx={{ my: 1, fontSize: 13 }}>
      <Box component="span" sx={dim}>Also mentioned on the page: </Box>
      {names.map((n) => (
        <QuestItemButton key={n} name={n} info={data.items[n]} onOpen={onOpenItem} />
      ))}
    </Box>
  )
}
