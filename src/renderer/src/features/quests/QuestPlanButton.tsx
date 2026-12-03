// quests/QuestPlanButton.tsx — the ONE "＋ Add to plan" / "✓ In plan" control, in the quest page's own
// words, wherever a quest can join the plan without opening it: a browse row (owner, relayed
// 2026-12-02), a next-in-chain box after a final step, the "All done" list, a quest-first node and
// its panel. It never opens the quest. Explicit add / remove, held while progress is still loading
// (a click before main answers could be lost or inverted: BRANCH_NOTES "Quests tab", Traps). The plan
// and the writes come through `QuestPlanContext`, provided once by QuestsView.

import { createContext, type JSX, useContext } from 'react'
import { Button } from '@mui/material'

export interface QuestPlanActions {
  /** the plan's quest pages */
  plan: ReadonlySet<string>
  /** progress has not arrived: every plan button waits */
  busy: boolean
  /** add (planned false) or remove (planned true) */
  toggle: (page: string, planned: boolean) => void
}

export const QuestPlanContext = createContext<QuestPlanActions | null>(null)

/** Wide enough for "＋ Add to plan", so the button never changes its row when it flips. */
export const QUEST_PLAN_BUTTON_WIDTH = 104

const BASE_SX = { whiteSpace: 'nowrap', textTransform: 'none', boxShadow: 'none' } as const
const ROW_SX = { ...BASE_SX, minWidth: QUEST_PLAN_BUTTON_WIDTH, py: 0.1, px: 1, fontSize: 12 } as const
const COMPACT_SX = { ...BASE_SX, minWidth: 0, py: 0, px: 0.75, fontSize: 11, lineHeight: '16px' } as const

export interface QuestPlanButtonProps {
  name: string
  planned: boolean
  busy: boolean
  onClick: () => void
  /** a small one inside a graph box */
  compact?: boolean
  testId?: string
}

export function QuestPlanButton({ name, planned, busy, onClick, compact = false, testId = 'quests-row-plan' }: QuestPlanButtonProps): JSX.Element {
  return (
    <Button
      size="small"
      variant={planned ? 'contained' : 'outlined'}
      color={planned ? 'success' : 'inherit'}
      disabled={busy}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      aria-pressed={planned}
      aria-label={planned ? `${name}: in plan. Remove from plan` : `Add ${name} to plan`}
      title={planned ? 'In your plan: click to remove it from the plan' : 'Add to plan: the quests you are working on'}
      data-testid={testId}
      data-planned={planned ? 'true' : 'false'}
      sx={compact ? COMPACT_SX : ROW_SX}
    >
      {planned ? '✓ In plan' : '＋ Add to plan'}
    </Button>
  )
}

/** The plan button for one quest page, through the tab's plan context; null outside the tab. */
export function QuestPlanToggle({ page, name, compact, testId }: { page: string; name: string; compact?: boolean; testId?: string }): JSX.Element | null {
  const ctx = useContext(QuestPlanContext)
  if (ctx === null) return null
  const planned = ctx.plan.has(page)
  return <QuestPlanButton name={name} planned={planned} busy={ctx.busy} onClick={() => ctx.toggle(page, planned)} {...(compact === undefined ? {} : { compact })} {...(testId === undefined ? {} : { testId })} />
}
