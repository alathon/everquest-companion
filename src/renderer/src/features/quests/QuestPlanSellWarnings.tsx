// QuestPlanSellWarnings.tsx - the Plan page's box for items the plan still needs that the saved
// /advl filters set to Sell (PR #21). Shown ONLY when there is one (owner, 2026-12-04: "Don't show
// if nothing to warn"): no box, no "all clear" line, no "checking" line, no box for a missing or
// unreadable file (main logs those).

import { type JSX, useMemo } from 'react'
import { Box, Button, Link, Stack, Typography } from '@mui/material'
import { questFilterWarnings, type QuestFilterWarning } from '../../../../shared/quests/questFilterWarnings'
import { questPlanItemNeeds } from '../../../../shared/quests/questLootWarn'
import { questCountKey } from '../../../../shared/quests/questEvidence'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import type { QuestTabData } from './questData'
import { useLootFilters } from './useLootFilters'

export function QuestSellWarningsPanel({ skippedRows, warnings, refresh, onOpenItem, questName }: {
  skippedRows: number
  warnings: readonly QuestFilterWarning[]
  refresh: () => void
  onOpenItem: (name: string) => void
  questName: (page: string) => string
}): JSX.Element | null {
  if (warnings.length === 0) return null
  return (
    <Box data-testid="quest-plan-sell-warnings" sx={{ my: 1.25, p: 1.5, border: 1, borderColor: 'warning.main', borderRadius: 2 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="subtitle2" color="warning.main">Set to Sell in /advl</Typography>
        <Button size="small" color="inherit" onClick={refresh}>Check again</Button>
      </Stack>
      <Typography variant="body2">These items are needed by unfinished Plan steps, but your saved loot filters sell them:</Typography>
      <Box component="ul" sx={{ my: 0.5, pl: 2.5 }}>
        {warnings.map((warning) => (
          <Typography component="li" variant="body2" key={warning.item}>
            <Link component="button" variant="body2" onClick={() => onOpenItem(warning.item)}>{warning.item}</Link>
            {' · '}{warning.quests.map(questName).join(', ')}
          </Typography>
        ))}
      </Box>
      {skippedRows > 0 && (
        <Typography variant="caption" color="text.secondary">{skippedRows} rows of the file could not be read; more may be set to Sell.</Typography>
      )}
    </Box>
  )
}

export function QuestPlanSellWarnings({ graph, plan, data, onOpenItem }: {
  graph: QuestGraph
  plan: readonly string[]
  data: QuestTabData
  onOpenItem: (name: string) => void
}): JSX.Element | null {
  const { result, refresh } = useLootFilters()
  const sell = result?.status === 'ready' ? result.sell : null
  // The plan's needs are walked only when the file sets something to Sell.
  const warnings = useMemo(
    () => (sell === null || sell.length === 0 ? [] : questFilterWarnings(questPlanItemNeeds(graph, plan, data.items, questCountKey), sell)),
    [graph, plan, data.items, sell]
  )
  if (result?.status !== 'ready') return null
  return (
    <QuestSellWarningsPanel
      skippedRows={result.skippedRows}
      warnings={warnings}
      refresh={refresh}
      onOpenItem={onOpenItem}
      questName={(page) => data.byPage.get(page)?.name ?? page}
    />
  )
}
