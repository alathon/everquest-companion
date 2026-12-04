// quests/QuestBrowseList.tsx — the result rows under sortable headers: pin star, name with its mini
// labels and a subtitle (rewards, the last always named, or "Item: X" when the search hit an item), start zone and giver, level, classes, and the
// plan button. On a narrow window a row keeps the name, the level and the plan button, as the
// mockup's phone layout does.
//
// TWO CONTROLS, TWO JOBS. The star PINS a quest to the top of this list (Malkil's ask); it is not the
// plan. The plan button at the row's end (owner, relayed 2026-12-02: add a quest to "my quests I'm
// working on" straight from the row) is the quest page's own "＋ Add to plan" / "✓ In plan" button in
// the same words: the same explicit add / remove, held back while progress is still loading.

import { type JSX, memo } from 'react'
import { Box, Button, ButtonBase, IconButton, Typography } from '@mui/material'
import StarIcon from '@mui/icons-material/Star'
import StarBorderIcon from '@mui/icons-material/StarBorder'
import { questClassesLabel, type QuestBrowseRow } from '@shared/quests/questBrowse'
import { questRewardLine, type QuestSortKey } from '@shared/quests/questBrowseSort'
import { SortLabel } from '../../lib/SortHeadCell'
import type { ColumnSortState } from '../../lib/useTableSort'
import { questHereWhy } from '@shared/quests/questHere'
import { QuestItemText } from './QuestItemText'
import { MiniLabel } from './questUi'
import { QuestPlanButton, QUEST_PLAN_BUTTON_WIDTH } from './QuestPlanButton'

const OUTER = '32px minmax(0,1fr) auto'
const COLUMNS = { xs: 'minmax(0,1fr) 48px', sm: 'minmax(0,2.2fr) minmax(0,1.6fr) 56px minmax(0,1fr)' }
const WIDE_ONLY = { display: { xs: 'none', sm: 'block' } }

const HEAD = { color: 'text.secondary' }

function HeaderRow({ sort }: { sort: ColumnSortState<QuestSortKey> }): JSX.Element {
  const head = (col: QuestSortKey, label: string): JSX.Element => (
    <SortLabel col={col} state={sort} testid={`quests-sort-${col}`}>
      {label}
    </SortLabel>
  )
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: OUTER, gap: 1.5, px: 1.5, py: 0.75, bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider' }}>
      <span />
      <Box sx={{ display: 'grid', gridTemplateColumns: COLUMNS, gap: 1.5 }}>
        <Typography variant="caption" sx={HEAD}>
          {head('quest', 'Quest')}
        </Typography>
        <Typography variant="caption" sx={{ ...HEAD, ...WIDE_ONLY }}>
          {head('start', 'Start')}
        </Typography>
        <Typography variant="caption" sx={HEAD}>
          {head('level', 'Level')}
        </Typography>
        <Typography variant="caption" sx={{ ...HEAD, ...WIDE_ONLY }}>
          {head('classes', 'Classes')}
        </Typography>
      </Box>
      <Typography variant="caption" sx={{ ...HEAD, minWidth: QUEST_PLAN_BUTTON_WIDTH }}>
        {head('plan', 'Plan')}
      </Typography>
    </Box>
  )
}

/** The row's second line: the searched item, else its rewards (`questRewardLine`: the last one always
 *  named), each name showing its item card. */
function Subtitle({ row }: { row: QuestBrowseRow }): JSX.Element {
  if (row.hit !== undefined) return <QuestItemText text={`Item: ${row.hit}`} items={[row.hit]} />
  const line = questRewardLine(row.quest.rewards)
  const first = line.first.join(', ')
  return (
    <span data-testid="quests-row-rewards">
      <QuestItemText text={first} items={line.first} />
      {line.more.length > 0 && (
        <Box component="span" title={line.more.join(', ')} data-testid="quests-row-rewards-more">
          {`, +${String(line.more.length)} more`}
        </Box>
      )}
      {line.last !== undefined && (
        <>
          {', '}
          <QuestItemText text={line.last} items={[line.last]} />
        </>
      )}
    </span>
  )
}

/** The mini labels after a quest's name: Epic, its era's day, Repeatable, Exp, No longer in game. */
function RowLabels({ row }: { row: QuestBrowseRow }): JSX.Element {
  const q = row.quest
  return (
    <>
      {row.epic && <MiniLabel label="Epic" tone="epic" />}
      {row.lock !== undefined && <MiniLabel label={row.lock} tone="lock" title="Opens with its expansion" />}
      {q.repeatable === true && <MiniLabel label="Repeatable" />}
      {q.expReward === true && <MiniLabel label="Exp" title="The page says it gives experience" />}
      {row.gone !== undefined && <MiniLabel label={row.gone.label} tone="lock" title={row.gone.hover} />}
      {row.here !== undefined && <MiniLabel label={questHereWhy(row.here)} title="What this quest has in your zone" />}
    </>
  )
}

interface RowProps {
  row: QuestBrowseRow
  planned: boolean
  /** progress has not arrived: a click now could be lost or inverted */
  busy: boolean
  onOpen: (page: string) => void
  onTogglePin: (page: string) => void
  onTogglePlan: (page: string, planned: boolean) => void
}

const Row = memo(function Row({ row, planned, busy, onOpen, onTogglePin, onTogglePlan }: RowProps): JSX.Element {
  const q = row.quest
  const dim = { fontSize: 12, color: 'text.secondary' }
  return (
    <Box data-testid="quests-row" data-page={q.page} sx={{ display: 'grid', gridTemplateColumns: OUTER, gap: 1.5, alignItems: 'center', px: 1.5, borderBottom: 1, borderColor: 'divider', opacity: row.lock === undefined ? 1 : 0.55, '&:hover': { bgcolor: 'background.paper' } }}>
      <IconButton
        size="small"
        onClick={() => onTogglePin(q.page)}
        aria-label={row.pinned ? `Unpin ${q.name} from the top of the list` : `Pin ${q.name}: keep it at the top of the list`}
        aria-pressed={row.pinned}
        title={row.pinned ? 'Pinned: click to unpin it from the top of the list' : 'Pin: keep this quest at the top of the list (not the plan)'}
        data-testid="quests-pin"
        sx={{ color: row.pinned ? 'primary.main' : 'text.disabled' }}
      >
        {row.pinned ? <StarIcon fontSize="small" /> : <StarBorderIcon fontSize="small" />}
      </IconButton>
      <ButtonBase onClick={() => onOpen(q.page)} sx={{ display: 'block', textAlign: 'left', py: 1, minWidth: 0 }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: COLUMNS, gap: 1.5, alignItems: 'center' }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography component="span" variant="body2" sx={{ fontWeight: 600 }}>
              {q.name}
            </Typography>
            <RowLabels row={row} />
            <Typography component="span" sx={{ ...dim, display: 'block' }}>
              <Subtitle row={row} />
            </Typography>
          </Box>
          <Typography component="span" sx={{ ...dim, ...WIDE_ONLY, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {q.startZone ?? '?'}
            <br />
            {q.giver ?? ''}
          </Typography>
          <Typography component="span" sx={dim} data-testid="quests-row-level">
            {q.minLevel ?? '?'}
          </Typography>
          <Typography component="span" sx={{ ...dim, ...WIDE_ONLY }}>
            {questClassesLabel(q.classes)}
          </Typography>
        </Box>
      </ButtonBase>
      <QuestPlanButton name={q.name} planned={planned} busy={busy} onClick={() => onTogglePlan(q.page, planned)} />
    </Box>
  )
})

export interface QuestBrowseListProps {
  rows: readonly QuestBrowseRow[]
  limit: number
  onShowMore: () => void
  onOpen: (page: string) => void
  onTogglePin: (page: string) => void
  /** the plan's quest pages */
  plan: ReadonlySet<string>
  /** progress has not arrived yet: the plan buttons wait */
  planBusy: boolean
  /** add (planned false) or remove (planned true): explicit, never a blind toggle */
  onTogglePlan: (page: string, planned: boolean) => void
  /** the headers' sort; `rows` arrive already in its order */
  sort: ColumnSortState<QuestSortKey>
}

export function QuestBrowseList({ rows, limit, onShowMore, onOpen, onTogglePin, plan, planBusy, onTogglePlan, sort }: QuestBrowseListProps): JSX.Element {
  return (
    <>
      <Box data-testid="quests-list" sx={{ border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
        <HeaderRow sort={sort} />
        {rows.slice(0, limit).map((row) => (
          <Row key={row.quest.page} row={row} planned={plan.has(row.quest.page)} busy={planBusy} onOpen={onOpen} onTogglePin={onTogglePin} onTogglePlan={onTogglePlan} />
        ))}
      </Box>
      {rows.length > limit && (
        <Box sx={{ my: 1.25 }}>
          <Button variant="outlined" size="small" onClick={onShowMore} data-testid="quests-show-more">
            Show more ({rows.length - limit})
          </Button>
        </Box>
      )}
    </>
  )
}
