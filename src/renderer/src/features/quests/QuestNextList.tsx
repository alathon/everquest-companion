// quests/QuestNextList.tsx — the next quests in the chain as a short list (owner, relayed 2026-12-02:
// "I shouldn't have to exit the plan to go look at the next quest in the chain of related quests"):
// "SoulFire is used by: The Fiery Avenger ＋ Add to plan, ...". Shown inside "All done", at the foot of
// the List view, and for final steps Hide complete took off the graph. Each name opens the quest; the
// plan button adds it in place; "+N more" opens the rest of that source's list.

import type { JSX } from 'react'
import { Box, Link, Typography } from '@mui/material'
import { questNextGroups, type QuestNextLink } from '@shared/quests/questNextChain'
import type { QuestEntry } from '@shared/types'
import { QuestPlanToggle } from './QuestPlanButton'

export interface QuestNextListProps {
  links: readonly QuestNextLink[]
  byPage: ReadonlyMap<string, QuestEntry>
  onOpenQuest: (page: string) => void
  onExpand: (via: string) => void
  /** a heading ("Next in chain"); none inside "All done" */
  title?: string
}

export function QuestNextList({ links, byPage, onOpenQuest, onExpand, title }: QuestNextListProps): JSX.Element | null {
  const groups = questNextGroups(links, byPage)
  if (groups.length === 0) return null
  return (
    <Box data-testid="quest-next-list" sx={{ mt: 1, fontSize: 13 }}>
      {title !== undefined && (
        <Typography variant="subtitle2" component="h3" sx={{ fontWeight: 600, mb: 0.5 }}>
          {title}
        </Typography>
      )}
      {groups.map((g) => (
        <Box key={g.page} data-testid="quest-next-group" data-page={g.page} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 10px', my: 0.5 }}>
          <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>{`${g.reward} is used by:`}</Box>
          {g.links.map((l) =>
            l.more === undefined ? (
              <Box key={l.page} component="span" data-testid="quest-next-item" data-page={l.page} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                <Link component="button" type="button" color="inherit" onClick={() => onOpenQuest(l.page)} sx={{ fontSize: 13, fontWeight: 600, verticalAlign: 'baseline' }}>
                  {byPage.get(l.page)?.name ?? l.page}
                </Link>
                <QuestPlanToggle page={l.page} name={byPage.get(l.page)?.name ?? l.page} compact testId="quest-next-plan" />
              </Box>
            ) : (
              <Link key={`more:${g.page}`} component="button" type="button" color="secondary" onClick={() => onExpand(g.page)} data-testid="quest-next-more" sx={{ fontSize: 13 }}>
                +{l.more} more
              </Link>
            )
          )}
        </Box>
      ))}
    </Box>
  )
}
