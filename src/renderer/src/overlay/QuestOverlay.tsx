// QuestOverlay — the quest overlay (owner, 2026-12-02, plan D30: "we need a quest overlay so they
// don't have to exit and come back to the app, it needs to be LIST VIEW only and very very simple,
// but have all the icons to indicate information and stuff"; "they can sort by what's next, or,
// what's closest zone, and have a ready"). The open steps of the Quests tab's plan as ONE flat list:
// a Done box, the step, its zone and count, its marks as icons. No graph, no panel.
//
// IT DERIVES NOTHING. The main window builds the rows from the tab's own graph, progress and evidence
// (features/quests/QuestOverlayPublisher.tsx) and writes them into the storage this window shares
// with it (shared/quests/questOverlay.ts); this file reads them, follows the `storage` event, and
// sorts and filters them through shared/quests/questOverlayView.ts. A tick is a request written back
// to that storage; the main window sends it through the tab's write door, so the two never disagree.
// The sort, Ready, Focus and Status picks live in this window's own saved config (`questOverlay`), like
// the Sky quest overlay's Icons chip. The legend colours are the tab's (`eq.questMarkColors`). The
// Status section at the foot shows the newest quest item events (questOverlayStatus.tsx). A step whose
// spot the quest data states carries a map-marker button that copies a `/waypoint` to it (questWayCopy.ts).
//
// MUI-FREE, plain divs and inline styles, like every file in this bundle.

import { type JSX, useEffect, useMemo, useState } from 'react'
import { BG_ALPHA_MAX, BG_ALPHA_MIN, BG_ALPHA_STEP } from '@shared/overlayBgAlpha'
import { QUEST_MARK_COLORS_KEY, readMarkColors, type QuestMarkColors } from '@shared/quests/questLegend'
import {
  EMPTY_QUEST_OVERLAY,
  QUEST_OVERLAY_KEY,
  QUEST_OVERLAY_TICK_KEY,
  parseQuestOverlay,
  questOverlayTickRequest,
  type QuestOverlayPayload,
  type QuestOverlayRow
} from '@shared/quests/questOverlay'
import {
  questOverlayEmptyText,
  questOverlayHiddenText,
  questOverlayTail,
  questOverlayView,
  readQuestOverlayKnobs,
  prunedPages,
  toggledCollapsed,
  type QuestOverlayKnobs,
  type QuestOverlaySort,
  type QuestOverlayView as QuestOverlayViewT
} from '@shared/quests/questOverlayView'
import { OverlayHeader } from './OverlayHeader'
import { FOOTER_ROW, OverlayContent } from './overlayScale'
import { QuestOverlayRowLine } from './questOverlayRow'
import { QuestOverlayStatus } from './questOverlayStatus'
import { QuestTreeList } from './questOverlayTreeList'
import { HoverCardLayer } from './hoverCardLayer'
import { questHereEmptyText, questHereTail, questNoZoneText, questOverlayTreeView, questTreePages, type QuestOverlayTreeView as QuestOverlayTreeViewT } from '@shared/quests/questOverlayTree'
import { TextScaleStepper } from './TextScaleStepper'
import { type OverlayChrome, useOverlayChrome } from './useOverlayChrome'
import { useSharedStorage } from './useSharedStorage'
import { CopyNote } from './CopyNote'
import { useQuestWayCopy } from './questWayCopy'
import { OVERLAY_FONT } from '../../../shared/overlayFont'

/** A quest gold, apart from the meters' darker gold and the other windows' accents. */
const ACCENT = '#e2c96b'
const ACCENT_BG = 'rgba(226,201,107,0.2)'
const DIM = 'rgba(255,255,255,0.5)'
const EDGE = 'rgba(255,255,255,0.18)'

const DEFAULT_COLORS = readMarkColors(null)

/** Ask the main window to tick (or untick) a row; it checks the row's own Done box first. */
function requestTick(row: QuestOverlayRow): void {
  const raw = questOverlayTickRequest(row, Date.now())
  if (raw === null) return
  try {
    localStorage.setItem(QUEST_OVERLAY_TICK_KEY, raw)
  } catch {
    // Storage refused: nothing is ticked, and the box stays as the rows say.
  }
}

function Segment({ on, testid, aria, onClick, children }: { on: boolean; testid: string; aria: string; onClick: () => void; children: string }): JSX.Element {
  return (
    <button
      type="button"
      data-testid={testid}
      aria-pressed={on}
      aria-label={aria}
      onClick={onClick}
      style={{ font: 'inherit', fontSize: 10, padding: '2px 7px', border: 'none', borderLeft: testid.endsWith('zone') ? `1px solid ${EDGE}` : 'none', cursor: 'pointer', whiteSpace: 'nowrap', color: on ? ACCENT : DIM, background: on ? ACCENT_BG : 'transparent' }}
    >
      {children}
    </button>
  )
}

type KnobPatch = Partial<QuestOverlayKnobs>

/** This zone: disabled, with the reason on hover, while the app does not know the player's zone. */
function HereSegment({ on, known, onClick }: { on: boolean; known: boolean; onClick: () => void }): JSX.Element {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  return (
    <span onMouseEnter={known ? undefined : (e) => setAnchor(e.currentTarget)} onMouseLeave={() => setAnchor(null)} style={{ display: 'flex' }}>
      <button
        type="button"
        data-testid="quest-overlay-here"
        aria-pressed={on && known}
        aria-label={known ? (on ? 'Show steps in every zone' : 'Show only the steps in your zone') : 'The app does not know your zone yet'}
        disabled={!known}
        onClick={onClick}
        style={{ font: 'inherit', fontSize: 10, padding: '2px 7px', border: 'none', cursor: known ? 'pointer' : 'default', whiteSpace: 'nowrap', color: on && known ? ACCENT : DIM, opacity: known ? 1 : 0.5, background: on && known ? ACCENT_BG : 'transparent' }}
      >
        This zone
      </button>
      {anchor !== null && (
        <HoverCardLayer anchor={anchor} onDismiss={() => setAnchor(null)}>
          <div data-testid="quest-overlay-here-why" style={{ background: 'rgba(14,17,21,0.97)', border: '1px solid rgba(255,255,255,0.18)', borderRadius: 6, padding: '5px 8px', fontSize: 10.5, color: '#f2f2f2' }}>
            The app does not know your zone yet: it reads it from your log when you zone.
          </div>
        </HoverCardLayer>
      )}
    </span>
  )
}

/** The switches under the title bar, while the overlay takes clicks (the Zone & loot tools row). */
function QuestTools({ k, set, noDrag, zoneKnown }: { k: QuestOverlayKnobs; set: (v: KnobPatch) => void; noDrag: React.CSSProperties; zoneKnown: boolean }): JSX.Element {
  const { sort, ready } = k
  return (
    <div style={{ ...noDrag, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, padding: '3px 8px', borderBottom: '1px solid rgba(255,255,255,0.08)', flexShrink: 0 }}>
      <span style={{ display: 'flex', border: `1px solid ${EDGE}`, borderRadius: 4, overflow: 'hidden', flexShrink: 0 }}>
        <Segment on={sort === 'next'} testid="quest-overlay-sort-next" aria="Sort by what is next" onClick={() => set({ sort: 'next' })}>
          Next
        </Segment>
        <Segment on={sort === 'zone'} testid="quest-overlay-sort-zone" aria="Sort by the closest zone" onClick={() => set({ sort: 'zone' })}>
          Closest zone
        </Segment>
      </span>
      <span style={{ display: 'flex', border: `1px solid ${EDGE}`, borderRadius: 4, overflow: 'hidden', flexShrink: 0 }}>
        <Segment on={ready} testid="quest-overlay-ready" aria={ready ? 'Show every open step' : 'Show only steps you are ready for'} onClick={() => set({ ready: !ready })}>
          Ready
        </Segment>
      </span>
      <span style={{ display: 'flex', border: `1px solid ${EDGE}`, borderRadius: 4, overflow: 'hidden', flexShrink: 0 }}>
        <Segment on={k.focus} testid="quest-overlay-focus" aria={k.focus ? 'Show every step' : 'Show only the current step and the next two'} onClick={() => set({ focus: !k.focus })}>
          Focus
        </Segment>
      </span>
      <span style={{ display: 'flex', border: `1px solid ${EDGE}`, borderRadius: 4, overflow: 'hidden', flexShrink: 0 }}>
        <Segment on={k.status} testid="quest-overlay-status-toggle" aria={k.status ? 'Hide the quest item status' : 'Show the quest item status'} onClick={() => set({ status: !k.status })}>
          Status
        </Segment>
      </span>
      <span style={{ display: 'flex', border: `1px solid ${EDGE}`, borderRadius: 4, overflow: 'hidden', flexShrink: 0 }}>
        <HereSegment on={k.here} known={zoneKnown} onClick={() => set({ here: !k.here })} />
      </span>
    </div>
  )
}

function QuestFooter({ bgAlpha, textScale, patch, noDrag }: { bgAlpha: number; textScale: number; patch: OverlayChrome['patch']; noDrag: React.CSSProperties }): JSX.Element {
  return (
    <div style={{ ...FOOTER_ROW, ...noDrag, gap: 6 }}>
      <input
        type="range"
        aria-label="Background opacity"
        min={BG_ALPHA_MIN}
        max={BG_ALPHA_MAX}
        step={BG_ALPHA_STEP}
        value={bgAlpha}
        onChange={(e) => {
          patch({ bgAlpha: Number(e.target.value) })
        }}
        style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 20, accentColor: ACCENT, height: 4 }}
      />
      <TextScaleStepper textScale={textScale} patch={patch} noDrag={noDrag} />
    </div>
  )
}

/** The note a waypoint copy leaves (CopyNote.tsx, the Zone & loot overlay's), while it lasts. */
function WayNote({ note }: { note: string | null }): JSX.Element | null {
  return note === null ? null : <CopyNote text={note} testId="quest-overlay-note" />
}

function FootLine({ text, testId }: { text: string | undefined; testId: string }): JSX.Element | null {
  if (text === undefined || text === '') return null
  return (
    <div data-testid={testId} style={{ fontSize: 9.5, color: DIM, padding: '4px 4px 2px' }}>
      {text}
    </div>
  )
}

interface ListProps {
  payload: QuestOverlayPayload
  view: QuestOverlayViewT
  tree: QuestOverlayTreeViewT | null
  sort: QuestOverlaySort
  focus: boolean
  /** This zone is on: the player's zone */
  here: string | undefined
  m: QuestMarkColors
  interactive: boolean
  onToggleQuest: (page: string) => void
  onRevealQuest: (page: string) => void
  /** a row's map-marker button: copy a waypoint to its spot */
  onWay: (row: QuestOverlayRow) => void
}

function emptyLine(p: ListProps): string {
  const shown = p.tree === null ? p.view.shown : p.tree.shown
  if (p.here !== undefined && p.payload.loaded && p.payload.rows.length > 0 && shown === 0) return questHereEmptyText(p.here, p.payload.rows)
  return questOverlayEmptyText({ loaded: p.payload.loaded, noCharacter: p.payload.noCharacter === true, plan: p.payload.plan, rows: p.payload.rows.length, shown })
}

function QuestList(p: ListProps): JSX.Element {
  const { view, tree, m, interactive } = p
  const empty = emptyLine(p)
  const counts = tree ?? view
  return (
    <>
      {empty !== '' && (
        <div data-testid="quest-overlay-empty" style={{ fontSize: 10.5, color: DIM, padding: '8px 4px' }}>
          {empty}
        </div>
      )}
      {tree !== null ? (
        <QuestTreeList lines={tree.lines} {...(tree.next === undefined ? {} : { next: tree.next })} m={m} interactive={interactive} onTick={requestTick} onToggleQuest={p.onToggleQuest} onRevealQuest={p.onRevealQuest} onWay={p.onWay} />
      ) : (
        view.groups.map((g) => (
          <div key={g.label} data-testid="quest-overlay-group" data-zone={g.zone ?? ''}>
            {g.label !== '' && (
              <div data-testid="quest-overlay-zone" style={{ fontSize: 9.5, fontWeight: 700, color: ACCENT, padding: '4px 4px 1px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {g.label}
              </div>
            )}
            {g.rows.map((r, i) => (
              <QuestOverlayRowLine key={r.key} row={r} index={i} m={m} sub={p.sort === 'next' ? 'zone' : 'for'} interactive={interactive} onTick={requestTick} focus={p.focus} onWay={p.onWay} />
            ))}
          </div>
        ))
      )}
      <FootLine text={questOverlayHiddenText(counts.hidden, counts.later)} testId="quest-overlay-hidden" />
      <FootLine text={questNoZoneText(counts.noZone)} testId="quest-overlay-no-zone" />
    </>
  )
}

/** What the list draws under the switches: This zone first (it follows the player live through the
 *  payload's zone), then Ready, then Focus; the tree in the Next sort when the payload carries one. */
function useListModel(payload: QuestOverlayPayload, k: QuestOverlayKnobs): { zone: string | undefined; here: string | undefined; view: QuestOverlayViewT; tree: QuestOverlayTreeViewT | null } {
  const zone = payload.zone
  const here = k.here && zone !== undefined ? zone : undefined
  const { sort, ready, focus, collapsed, revealed } = k
  const view = useMemo(() => questOverlayView(payload.rows, { sort, ready, focus, ...(zone === undefined ? {} : { here: zone }), onlyHere: here !== undefined }), [payload.rows, sort, ready, focus, zone, here])
  const tree = useMemo(
    () => (sort === 'next' && payload.tree !== undefined ? questOverlayTreeView(payload.tree, payload.rows, { ready, focus, ...(here === undefined ? {} : { here }), collapsed: new Set(collapsed), revealed: new Set(revealed) }) : null),
    [sort, payload.tree, payload.rows, ready, focus, here, collapsed, revealed]
  )
  return { zone, here, view, tree }
}

/** The remembered folded and opened quests lose the pages that left the plan (once the payload has its
 *  tree, so a loading overlay never wipes them). */
function usePrunePlanPages(payload: QuestOverlayPayload, k: QuestOverlayKnobs, set: (v: KnobPatch) => void): void {
  const pages = useMemo(() => (payload.loaded && payload.tree !== undefined ? questTreePages(payload.tree) : null), [payload])
  const { collapsed, revealed } = k
  useEffect(() => {
    if (pages === null) return
    const c = prunedPages(collapsed, pages)
    const r = prunedPages(revealed, pages)
    if (c !== collapsed || r !== revealed) set({ collapsed: [...c], revealed: [...r] })
    // set is a fresh closure each render; the lists and the plan decide
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, collapsed.join('|'), revealed.join('|')])
}

/**
 * A MOUSE CLICK NEVER LEAVES A CONTROL FOCUSED (owner, 2026-12-03: after Next -> Closest zone a Done box
 * wore a focus ring he never gave it). A button or a box pressed with the mouse would otherwise keep the
 * focus; the player goes back to the game (alt-tab, a key), and when the window is active again Chromium
 * gives that control the focus back and, the last input being a key, draws its ring. So a mouse press on
 * one does not take the focus (its click still acts), and leaving the window drops whatever had it. Tab
 * still moves the focus and shows the ring: keyboard use keeps working.
 */
function keepFocusOnMouse(e: React.MouseEvent): void {
  if (e.target instanceof Element && e.target.closest('button, input[type="checkbox"]') !== null) e.preventDefault()
}

function useNoStaleFocus(): void {
  useEffect(() => {
    const drop = (): void => {
      const el = document.activeElement
      if (el instanceof HTMLElement && el !== document.body) el.blur()
    }
    window.addEventListener('blur', drop)
    return () => {
      window.removeEventListener('blur', drop)
    }
  }, [])
}

export default function QuestOverlay(): JSX.Element {
  const payload = useSharedStorage(QUEST_OVERLAY_KEY, parseQuestOverlay, EMPTY_QUEST_OVERLAY)
  const m = useSharedStorage(QUEST_MARK_COLORS_KEY, readMarkColors, DEFAULT_COLORS)
  const { locked, bgAlpha, textScale, hovering, patch, toggleLock, capture, dragRegion, noDrag, config } = useOverlayChrome()
  const stored = config?.questOverlay
  const k = readQuestOverlayKnobs(stored)
  const { sort, ready } = k
  // Only what the player touched is written: an untouched switch keeps following its default.
  const set = (v: KnobPatch): void => {
    patch({ questOverlay: { ...stored, ...v } })
  }
  const { zone, here, view, tree } = useListModel(payload, k)
  const onToggleQuest = (page: string): void => {
    set({ collapsed: toggledCollapsed(k.collapsed, page) })
  }
  const onRevealQuest = (page: string): void => {
    set({ revealed: toggledCollapsed(k.revealed, page) })
  }
  usePrunePlanPages(payload, k, set)
  const way = useQuestWayCopy()
  useNoStaleFocus()

  return (
    <div
      data-testid="quest-overlay"
      data-sort={sort}
      data-ready={ready ? 'true' : 'false'}
      data-status={k.status ? 'true' : 'false'}
      data-focus={k.focus ? 'true' : 'false'}
      data-here={here === undefined ? 'false' : 'true'}
      data-tree={tree === null ? 'false' : 'true'}
      onMouseDown={keepFocusOnMouse}
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: OVERLAY_FONT,
        color: '#f2f2f2',
        background: `rgba(14,17,21,${String(bgAlpha)})`,
        border: locked ? '1px solid rgba(255,255,255,0.04)' : `1px solid ${ACCENT}66`,
        borderRadius: 8,
        boxSizing: 'border-box',
        overflow: 'hidden'
      }}
    >
      <OverlayHeader
        tag="QUEST"
        title={sort === 'zone' ? 'Quests by zone' : 'Next quest steps'}
        titleColor={ACCENT}
        tail={here === undefined ? questOverlayTail(view, ready) : questHereTail(payload.rows, here)}
        tailTitle="Open steps of your Quests tab plan"
        iconAccentBg={ACCENT_BG}
        chrome={{ locked, hovering, dragRegion, noDrag, toggleLock, capture }}
      />
      {!locked && <QuestTools k={k} set={set} noDrag={noDrag} zoneKnown={zone !== undefined} />}
      {/* the main window's word that the log's ticks are still coming: one quiet line, no tooltip */}
      <FootLine text={payload.logNote} testId="quest-overlay-log-note" />

      <OverlayContent textScale={textScale} testId="quest-overlay-rows" locked={locked} capture={capture}>
        <QuestList payload={payload} view={view} tree={tree} sort={sort} focus={k.focus} here={here} m={m} interactive={!locked} onToggleQuest={onToggleQuest} onRevealQuest={onRevealQuest} onWay={way.copy} />
      </OverlayContent>
      <WayNote note={way.note} />
      {k.status && <QuestOverlayStatus />}

      {!locked && <QuestFooter bgAlpha={bgAlpha} textScale={textScale} patch={patch} noDrag={noDrag} />}
    </div>
  )
}
