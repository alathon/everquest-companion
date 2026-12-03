// quests/QuestBrowseList.tsx — the result rows: pin star, name with its mini labels and a subtitle
// (rewards, or "Item: X" when the search hit an item), start zone and giver, level, classes. On a
// narrow window a row keeps the name and the level, as the mockup's phone layout does.

import { type JSX, memo } from 'react'
import { Box, Button, ButtonBase, IconButton, Typography } from '@mui/material'
import StarIcon from '@mui/icons-material/Star'
import StarBorderIcon from '@mui/icons-material/StarBorder'
import { questClassesLabel, type QuestBrowseRow } from '@shared/quests/questBrowse'
import { QuestItemText } from './QuestItemText'
import { MiniLabel } from './questUi'

const OUTER = '32px minmax(0,1fr)'
const COLUMNS = { xs: 'minmax(0,1fr) 48px', sm: 'minmax(0,2.2fr) minmax(0,1.6fr) 56px minmax(0,1fr)' }
const WIDE_ONLY = { display: { xs: 'none', sm: 'block' } }

function HeaderRow(): JSX.Element {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: OUTER, gap: 1.5, px: 1.5, py: 0.75, bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider' }}>
      <span />
      <Box sx={{ display: 'grid', gridTemplateColumns: COLUMNS, gap: 1.5 }}>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          Quest
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary', ...WIDE_ONLY }}>
          Start
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          Level
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary', ...WIDE_ONLY }}>
          Classes
        </Typography>
      </Box>
    </Box>
  )
}

/** The items the subtitle names: the searched item, else the first two rewards (each shows the item card). */
function subtitleItems(row: QuestBrowseRow): string[] {
  return row.hit !== undefined ? [row.hit] : (row.quest.rewards ?? []).slice(0, 2).map((r) => r.name)
}

function subtitle(row: QuestBrowseRow): string {
  if (row.hit !== undefined) return `Item: ${row.hit}`
  return (row.quest.rewards ?? []).slice(0, 2).map((r) => r.name).join(', ')
}

const Row = memo(function Row({ row, onOpen, onTogglePin }: { row: QuestBrowseRow; onOpen: (page: string) => void; onTogglePin: (page: string) => void }): JSX.Element {
  const q = row.quest
  const dim = { fontSize: 12, color: 'text.secondary' }
  return (
    <Box data-testid="quests-row" data-page={q.page} sx={{ display: 'grid', gridTemplateColumns: OUTER, gap: 1.5, alignItems: 'center', px: 1.5, borderBottom: 1, borderColor: 'divider', opacity: row.lock === undefined ? 1 : 0.55, '&:hover': { bgcolor: 'background.paper' } }}>
      <IconButton
        size="small"
        onClick={() => onTogglePin(q.page)}
        aria-label={row.pinned ? `Unpin ${q.name}` : `Pin ${q.name} to the top`}
        title={row.pinned ? 'Unpin from the top of the list' : 'Pin to the top of the list'}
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
            {row.epic && <MiniLabel label="Epic" tone="epic" />}
            {row.lock !== undefined && <MiniLabel label={row.lock} tone="lock" title="Opens with its expansion" />}
            {q.repeatable === true && <MiniLabel label="Repeatable" />}
            {q.expReward === true && <MiniLabel label="Exp" title="The page says it gives experience" />}
            <Typography component="span" sx={{ ...dim, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <QuestItemText text={subtitle(row)} items={subtitleItems(row)} />
            </Typography>
          </Box>
          <Typography component="span" sx={{ ...dim, ...WIDE_ONLY, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {q.startZone ?? '?'}
            <br />
            {q.giver ?? ''}
          </Typography>
          <Typography component="span" sx={dim}>
            {q.minLevel ?? '?'}
          </Typography>
          <Typography component="span" sx={{ ...dim, ...WIDE_ONLY }}>
            {questClassesLabel(q.classes)}
          </Typography>
        </Box>
      </ButtonBase>
    </Box>
  )
})

export interface QuestBrowseListProps {
  rows: readonly QuestBrowseRow[]
  limit: number
  onShowMore: () => void
  onOpen: (page: string) => void
  onTogglePin: (page: string) => void
}

export function QuestBrowseList({ rows, limit, onShowMore, onOpen, onTogglePin }: QuestBrowseListProps): JSX.Element {
  return (
    <>
      <Box data-testid="quests-list" sx={{ border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
        <HeaderRow />
        {rows.slice(0, limit).map((row) => (
          <Row key={row.quest.page} row={row} onOpen={onOpen} onTogglePin={onTogglePin} />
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
