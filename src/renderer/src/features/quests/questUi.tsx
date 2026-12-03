// quests/questUi.tsx — the small pieces every Quests screen draws: the mini label on a list row, an
// item's source tags, an item button (name, tags, hover card, click opens the side panel), and a
// name link (an NPC, a zone, a quest).

import type { JSX, ReactNode } from 'react'
import { Box, ButtonBase, Typography } from '@mui/material'
import type { QuestItemInfo } from '@shared/quests/types'
import { questItemCardName } from '@shared/quests/questItemCard'
import { itemDisplayName } from '@shared/itemDisplayName'
import { QUEST_ITEM_TAG_LABEL, questItemTags, type QuestItemTag } from '@shared/quests/questItemTags'
import { KnownItemTooltip } from '../../lib/KnownItemTooltip'
import { CellLink } from '../../lib/CellLink'

export type MiniTone = 'epic' | 'lock' | 'plain'

const MINI_COLOR: Record<MiniTone, string> = { epic: 'primary.main', lock: 'warning.main', plain: 'text.secondary' }

/** "Epic", "Dec 8", "Repeatable", "Exp" beside a quest name. */
export function MiniLabel({ label, tone = 'plain', title }: { label: string; tone?: MiniTone; title?: string }): JSX.Element {
  const color = MINI_COLOR[tone]
  return (
    <Box
      component="span"
      title={title}
      sx={{
        display: 'inline-block',
        fontSize: 11,
        lineHeight: '16px',
        px: 0.75,
        ml: 0.5,
        borderRadius: 2,
        border: 1,
        borderColor: tone === 'plain' ? 'divider' : color,
        color,
        fontWeight: 500,
        verticalAlign: 'middle'
      }}
    >
      {label}
    </Box>
  )
}

const TAG_COLOR: Record<QuestItemTag, string> = {
  dropped: 'error.main',
  purchased: 'warning.main',
  crafted: 'secondary.main',
  questReward: '#b39ddb',
  foraged: '#5fc4b8',
  groundSpawn: '#5fc4b8',
  fromThisQuest: 'primary.main',
  none: 'text.secondary'
}

/** One source tag: "Dropped", "Crafted", "No source data". */
export function ItemTag({ tag }: { tag: QuestItemTag }): JSX.Element {
  const color = TAG_COLOR[tag]
  return (
    <Box
      component="span"
      sx={{ fontSize: 11, lineHeight: '16px', px: 0.625, borderRadius: 1.75, border: 1, borderColor: tag === 'none' ? 'divider' : color, color, whiteSpace: 'nowrap' }}
    >
      {QUEST_ITEM_TAG_LABEL[tag]}
    </Box>
  )
}

export interface QuestItemButtonProps {
  name: string
  count?: number
  info: QuestItemInfo | undefined
  /** an earlier step of the quest on screen hands the player this item */
  fromThisQuest?: boolean
  onOpen: (name: string) => void
}

/** An item name with its tags; hover shows the item card, click opens the side panel. */
export function QuestItemButton({ name, count, info, fromThisQuest = false, onOpen }: QuestItemButtonProps): JSX.Element {
  return (
    <ButtonBase
      onClick={() => onOpen(name)}
      data-testid="quests-item"
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, mr: 0.75, my: 0.25, textAlign: 'left', justifyContent: 'flex-start', borderRadius: 0.5, '&:hover .qname': { textDecoration: 'underline' } }}
    >
      <KnownItemTooltip name={questItemCardName(name, info)} clickThrough>
        <Typography component="span" variant="body2" className="qname">
          {itemDisplayName(name, count)}
        </Typography>
      </KnownItemTooltip>
      {count !== undefined && count > 1 && (
        <Typography component="span" variant="caption" sx={{ color: 'text.secondary' }}>
          ×{count}
        </Typography>
      )}
      {questItemTags(info, fromThisQuest).map((t) => (
        <ItemTag key={t} tag={t} />
      ))}
    </ButtonBase>
  )
}

/** A name that opens something (an NPC, a zone, a quest); plain text when there is nothing to open. */
export function NameLink({ text, onOpen }: { text: string; onOpen?: () => void }): JSX.Element {
  if (onOpen === undefined) return <>{text}</>
  return <CellLink text={text} onOpen={onOpen} />
}

/** A titled card, as the quest page lays its facts out. */
export function QuestCard({ title, aside, children, testId }: { title: string; aside?: ReactNode; children: ReactNode; testId?: string }): JSX.Element {
  return (
    <Box data-testid={testId} sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 2, px: 1.75, py: 1.5, minWidth: 0 }}>
      <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 600, mb: 1 }}>
        {title}
        {aside !== undefined && (
          <Typography component="span" variant="caption" sx={{ color: 'text.secondary', ml: 1, fontWeight: 400 }}>
            {aside}
          </Typography>
        )}
      </Typography>
      {children}
    </Box>
  )
}

/** "mobs L12-24" for a zone's typical band, or nothing. */
export function bandText(band: { typical: readonly [number, number] } | undefined | null): string {
  return band ? `mobs L${String(band.typical[0])}-${String(band.typical[1])}` : ''
}
