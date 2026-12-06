// quests/QuestEpicsBanner.tsx — the banner at the top of the Quests tab's list (owner, 2026-12-05: "on the
// quests page, can we somehow "advertise" the epics with a message up top larger saying "get ready for kunark
// epics, reminder that no new items or quests have been validated!""). The words and the era rule are
// shared/quests/questEpicsBanner.ts.
//
// The app's notice look (MUI Alert with a title, as the Gear planner's explainer card), larger than the
// tab's hint text. Its button turns on the list's own "Epic quests" chip (no new view). Dismissed with the
// app's remembered close (`useBoolPref`, the planner explainer's store): one key per phase, so the reminder
// at launch shows again after the "get ready" banner was closed.

import type { JSX } from 'react'
import { Alert, AlertTitle, Button } from '@mui/material'
import { expansionInPlay } from '@shared/eraScope'
import { QUEST_EPICS_BANNER_SHOW, questEpicsBanner } from '@shared/quests/questEpicsBanner'
import { useMetVersion } from '../../lib/useMetInLog'
import { useBoolPref } from '../combat/useCombatPrefs'

export interface QuestEpicsBannerProps {
  /** the list's "Epic quests" chip is on: the button has nothing left to do */
  epicsShown: boolean
  onShowEpics: () => void
}

export function QuestEpicsBanner({ epicsShown, onShowEpics }: QuestEpicsBannerProps): JSX.Element | null {
  // the era answer moves with the log and the Expansions choice (EraWarning's rule)
  useMetVersion()
  const b = questEpicsBanner(expansionInPlay('kunark'))
  const [shown, setShown] = useBoolPref(b.key, true)
  if (!shown) return null
  return (
    <Alert
      severity="info"
      data-testid="quests-epics-banner"
      data-phase={b.phase}
      onClose={() => setShown(false)}
      sx={{ mb: 1.5, alignItems: 'center', '& .MuiAlert-message': { flexGrow: 1 } }}
    >
      <AlertTitle sx={{ fontSize: 18, fontWeight: 700, mb: 0.25 }}>{b.title}</AlertTitle>
      <span style={{ fontSize: 15 }}>{b.text}</span>
      {!epicsShown && (
        <Button size="small" variant="outlined" color="inherit" onClick={onShowEpics} data-testid="quests-epics-banner-show" sx={{ ml: 1.5, borderRadius: 4, verticalAlign: 'baseline' }}>
          {QUEST_EPICS_BANNER_SHOW}
        </Button>
      )}
    </Alert>
  )
}
