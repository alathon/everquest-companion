// quests/QuestsView.tsx — THE QUESTS TAB (plans/2026-12-01-quests.md, Q1): the list, a quest's
// page and the plan, with the tab's own Back / Forward between pages (Alt+Left / Alt+Right), the
// side panel for an item, an NPC or a zone, and the app's full item card.
//
// PROGRESS COMES THROUGH ONE SEAM (questProgressSeam.ts); everything below takes it as props.

import { type JSX, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Box, CircularProgress, Stack, Typography } from '@mui/material'
import type { ClassAbbr } from '@shared/classCombo'
import { resolvedClasses } from '@shared/classCombo'
import type { ZoneShort } from '@shared/maps'
import type { NavBack } from '../../appRouting'
import { useBackTarget } from '../../appBack'
import { noteBack } from '../../lib/navReturn'
import type { MobTarget } from '../mobs/mobTarget'
import { ItemDrillDown } from '../mobs/MobDropRow'
import { useComboSnap } from '../profiles/ClassComboData'
import { QuestBrowse } from './QuestBrowse'
import { QuestNavRow } from './QuestNavRow'
import { QuestPage } from './QuestPage'
import { QuestPlanPage } from './QuestPlanPage'
import { QuestSidePanel, type QuestPanelTarget } from './QuestSidePanel'
import { useQuestData, type QuestTabData } from './questData'
import { BROWSE, type QuestSnapshot } from './questHistory'
import { zoneShortFor, type QuestLinks } from './questPlaces'
import { useQuestTabProgress, type QuestTabProgress } from './questProgressSeam'
import { useQuestTabState, type QuestTabState } from './useQuestTabState'

export interface QuestsViewProps {
  /** the app's Back contract: set when another tab's link opened a quest here */
  nav?: NavBack
  /** a quest page another tab asked for (`appRouting.openQuestPage`) */
  focusPage?: string | null
  focusNonce?: number
  onFocusConsumed?: () => void
  onOpenMob?: (t: MobTarget) => void
  onOpenMapZone?: (zone: ZoneShort) => void
  onOpenLoot?: (item: string) => void
}

/** The classes the app believes this character runs, for "My classes". */
function useMyClasses(): readonly ClassAbbr[] {
  const current = useComboSnap().current
  return useMemo(() => (current === null ? [] : resolvedClasses(current)), [current])
}

/** The doors a name opens: the panel, another quest in this tab, the Maps and Mobs tabs. */
function useQuestLinks(props: QuestsViewProps, tab: QuestTabState, setPanel: (t: QuestPanelTarget | null) => void): QuestLinks {
  const { onOpenMapZone, onOpenMob } = props
  const { go } = tab
  return useMemo(
    () => ({
      onOpenItem: (name: string) => setPanel({ kind: 'item', name }),
      onOpenNpc: (name: string) => setPanel({ kind: 'npc', name }),
      onOpenZone: (name: string) => setPanel({ kind: 'zone', name }),
      onOpenQuest: (page: string) => go({ kind: 'quest', page }),
      ...(onOpenMapZone === undefined
        ? {}
        : {
            onOpenMap: (zone: string) => {
              const short = zoneShortFor(zone)
              if (short !== null) onOpenMapZone(short)
            }
          }),
      ...(onOpenMob === undefined ? {} : { onOpenMob: (mob: string) => onOpenMob({ mob }) })
    }),
    [go, setPanel, onOpenMapZone, onOpenMob]
  )
}

/** A link from another tab: open that quest, then retire the ask. */
function useArrival(props: QuestsViewProps, go: QuestTabState['go']): void {
  const { focusPage, focusNonce, onFocusConsumed } = props
  useEffect(() => {
    if (focusPage === undefined || focusPage === null || focusPage === '') return
    go({ kind: 'quest', page: focusPage })
    onFocusConsumed?.()
  }, [focusPage, focusNonce, go, onFocusConsumed])
}

/** Alt+Left / Alt+Right walk the trail; the mouse's Back button walks it too, then leaves for the origin. */
function useQuestKeys(tab: QuestTabState, originBack: () => boolean): void {
  const { back, forward, go } = tab
  const onList = tab.nav.route.kind === 'browse'
  useEffect(() => {
    if (onList) return
    const onKey = (e: KeyboardEvent): void => {
      if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
      e.preventDefault()
      if (e.key === 'ArrowLeft') back()
      else forward()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onList, back, forward])
  useBackTarget(() => {
    if (back() || originBack()) return true
    if (onList) return false
    go(BROWSE)
    return true
  })
}

function Loading({ error }: { error?: string }): JSX.Element {
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', color: 'text.secondary', py: 4 }} data-testid="quests-loading">
      {error === undefined && <CircularProgress size={18} />}
      <Typography variant="body2">{error ?? 'Loading quest data…'}</Typography>
    </Stack>
  )
}

interface BodyProps {
  data: QuestTabData
  tab: QuestTabState
  prog: QuestTabProgress
  links: QuestLinks
  myClasses: readonly ClassAbbr[]
}

/** What the route puts on screen below the nav row. */
function RouteBody({ data, tab, prog, links, myClasses }: BodyProps): JSX.Element {
  const route = tab.nav.route
  const openPlan = (): void => tab.go({ kind: 'plan' })
  if (route.kind === 'plan') {
    return <QuestPlanPage data={data} progress={prog.progress} evidence={prog.evidence} links={links} onTogglePlan={prog.togglePlan} pageState={tab.pageState} onPageState={tab.patchPageState} />
  }
  if (route.kind === 'quest') {
    const quest = data.byPage.get(route.page)
    if (quest === undefined) {
      return (
        <Typography variant="body2" sx={{ color: 'text.secondary', py: 3 }} data-testid="quests-missing">
          &quot;{route.page}&quot; is not in the app&apos;s quest data any more. Pick another quest from the list.
        </Typography>
      )
    }
    return (
      <QuestPage
        quest={quest}
        data={data}
        progress={prog.progress}
        evidence={prog.evidence}
        links={links}
        onTogglePlan={prog.togglePlan}
        pageState={tab.pageState}
        onPageState={tab.patchPageState}
      />
    )
  }
  return (
    <QuestBrowse
      data={data}
      filters={tab.filters}
      onFilters={tab.setFilters}
      limit={tab.limit}
      onLimit={tab.setLimit}
      pins={prog.progress.pins}
      planCount={prog.progress.plan.length}
      myClasses={myClasses}
      onOpenQuest={links.onOpenQuest}
      onTogglePin={prog.togglePin}
      onOpenPlan={openPlan}
    />
  )
}

export default function QuestsView(props: QuestsViewProps): JSX.Element {
  const rootRef = useRef<HTMLDivElement>(null)
  const data = useQuestData()
  const tab = useQuestTabState(rootRef, !data.loading)
  const prog = useQuestTabProgress()
  const myClasses = useMyClasses()
  const [panel, setPanel] = useState<QuestPanelTarget | null>(null)
  const [fullItem, setFullItem] = useState<string | null>(null)
  const links = useQuestLinks(props, tab, setPanel)
  const appNav = props.nav
  const originBack = useCallback((): boolean => {
    const origin = appNav?.origin ?? null
    if (origin === null || appNav?.back() !== true) return false
    noteBack(origin.view)
    return true
  }, [appNav])
  useArrival(props, tab.go)
  useQuestKeys(tab, originBack)
  const closePanel = useCallback(() => setPanel(null), [])
  // A panel and the item card belong to the page they were opened on.
  const route = tab.nav.route
  useEffect(() => {
    closePanel()
    setFullItem(null)
  }, [route, closePanel])
  const nameOf = (s: QuestSnapshot): string => (s.route.kind === 'quest' ? (data.byPage.get(s.route.page)?.name ?? s.route.page) : s.route.kind === 'plan' ? 'Plan' : 'Quests')
  return (
    <Box ref={rootRef} data-testid="quests-view" sx={{ pb: 4 }}>
      <QuestNavRow
        nav={tab.nav}
        nameOf={nameOf}
        planCount={prog.progress.plan.length}
        originLabel={appNav?.origin?.label}
        onOrigin={appNav?.origin == null ? undefined : () => void originBack()}
        onList={() => tab.go(BROWSE)}
        onBack={() => void tab.back()}
        onForward={() => void tab.forward()}
        onOpenPlan={() => tab.go({ kind: 'plan' })}
      />
      {data.loading || data.error !== undefined ? <Loading error={data.error} /> : <RouteBody data={data} tab={tab} prog={prog} links={links} myClasses={myClasses} />}
      {panel !== null && <QuestSidePanel target={panel} data={data} links={links} onClose={closePanel} onFullItem={setFullItem} />}
      {fullItem !== null && <ItemDrillDown item={fullItem} onClose={() => setFullItem(null)} onOpenLoot={props.onOpenLoot} />}
    </Box>
  )
}
