// quests/QuestPlanPage.tsx — the plan route. FOR NOW the quests in the plan, each a link with a
// remove button; the merged plan graph, Next steps and "Still to get" replace this body (plan Q3).

import type { JSX } from 'react'
import { Box, Chip, Stack, Typography } from '@mui/material'
import type { QuestEvidence, QuestProgressState } from '@shared/quests/types'
import type { QuestTabData } from './questData'
import type { QuestLinks } from './questPlaces'

export interface QuestPlanPageProps {
  data: QuestTabData
  progress: QuestProgressState
  evidence: QuestEvidence
  links: QuestLinks
  onTogglePlan: (page: string) => void
  /** this page's own state, restored by Back / Forward (the graph's open nodes, view mode, group by zone) */
  pageState: Readonly<Record<string, unknown>>
  onPageState: (patch: Record<string, unknown>) => void
}

export function QuestPlanPage({ data, progress, links, onTogglePlan }: QuestPlanPageProps): JSX.Element {
  const plan = progress.plan
  return (
    <Box data-testid="quests-plan">
      <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
        Plan
      </Typography>
      {plan.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>
          Your plan is empty. Open a quest and press &quot;＋ Add to plan&quot;.
        </Typography>
      ) : (
        <>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {plan.length} {plan.length === 1 ? 'quest' : 'quests'} in your plan.
          </Typography>
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', my: 1.5 }}>
            {plan.map((page) => (
              <Chip
                key={page}
                label={data.byPage.get(page)?.name ?? page}
                variant="outlined"
                onClick={data.byPage.has(page) ? () => links.onOpenQuest(page) : undefined}
                onDelete={() => onTogglePlan(page)}
                data-testid="quests-plan-quest"
              />
            ))}
          </Stack>
        </>
      )}
    </Box>
  )
}
