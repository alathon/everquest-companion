import { type JSX, useMemo } from 'react'
import { Box, Button, Link, Stack, Typography } from '@mui/material'
import { questFilterWarnings, type QuestFilterWarning } from '../../../../shared/quests/questFilterWarnings'
import { questPlanItemNeeds } from '../../../../shared/quests/questLootWarn'
import { questCountKey } from '../../../../shared/quests/questEvidence'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import type { LootFilterResult } from '@shared/lootFilters'
import type { QuestTabData } from './questData'
import { useLootFilters, type LootFilterState } from './useLootFilters'

const UNAVAILABLE: Record<Extract<LootFilterResult, { status: 'unavailable' }>['reason'], string> = {
  'no-character': 'No active character to check.',
  missing: 'The active character’s loot filter file was not found.',
  unreadable: 'The active character’s loot filter file could not be read.',
  invalid: 'The active character’s loot filter file could not be understood.'
}

export function QuestSellWarningsPanel({ state, warnings, refresh, onOpenItem, questName }: {
  state: LootFilterState
  warnings: readonly QuestFilterWarning[]
  refresh: () => void
  onOpenItem: (name: string) => void
  questName: (page: string) => string
}): JSX.Element {
  return (
    <Box data-testid="quest-plan-sell-warnings" sx={{ my: 1.25, p: 1.5, border: 1, borderColor: 'divider', borderRadius: 2 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="subtitle2">/advl Sell settings</Typography>
        <Button size="small" onClick={refresh} disabled={state.status === 'loading'}>Refresh</Button>
      </Stack>
      {state.status === 'loading' && <Typography variant="body2">Checking the active character’s saved loot filters…</Typography>}
      {state.status === 'unavailable' && (
        <Typography variant="body2" color="text.secondary">{UNAVAILABLE[state.reason]} Sell conflicts have not been checked.</Typography>
      )}
      {state.status === 'ready' && (
        <>
          <Typography variant="caption" color="text.secondary">Saved filters for {state.character}. Change settings in /advl, then refresh.</Typography>
          {state.skippedRows > 0 && (
            <Typography variant="body2" color="warning.main">Incomplete check: {state.skippedRows} unreadable rows. More Sell conflicts may exist.</Typography>
          )}
          {warnings.length === 0 && state.skippedRows === 0 && (
            <Typography variant="body2">No needed Plan items are set to Sell in this saved file.</Typography>
          )}
          {warnings.length > 0 && (
            <>
              <Typography variant="body2" color="warning.main">These items are needed by unfinished Plan steps but are set to Sell:</Typography>
              <Box component="ul" sx={{ my: 0.5, pl: 2.5 }}>
                {warnings.map((warning) => (
                  <Typography component="li" variant="body2" key={warning.item}>
                    <Link component="button" variant="body2" onClick={() => onOpenItem(warning.item)}>{warning.item}</Link>
                    {' · '}{warning.quests.map(questName).join(', ')}
                  </Typography>
                ))}
              </Box>
            </>
          )}
        </>
      )}
    </Box>
  )
}

export function QuestPlanSellWarnings({ graph, plan, data, onOpenItem }: {
  graph: QuestGraph
  plan: readonly string[]
  data: QuestTabData
  onOpenItem: (name: string) => void
}): JSX.Element {
  const { state, refresh } = useLootFilters()
  const needs = useMemo(() => questPlanItemNeeds(graph, plan, data.items, questCountKey), [graph, plan, data.items])
  const warnings = useMemo(() => state.status === 'ready' ? questFilterWarnings(needs, state.entries) : [], [needs, state])
  return <QuestSellWarningsPanel state={state} warnings={warnings} refresh={refresh} onOpenItem={onOpenItem} questName={(page) => data.byPage.get(page)?.name ?? page} />
}
