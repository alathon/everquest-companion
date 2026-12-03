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
// The sort and Ready picks live in this window's own saved config (`questSort`, `questReady`), like
// the Sky quest overlay's Icons chip. The legend colours are the tab's (`eq.questMarkColors`).
//
// MUI-FREE, plain divs and inline styles, like every file in this bundle.

import { type JSX, useEffect, useState } from 'react'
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
  readQuestOverlaySort,
  type QuestOverlaySort,
  type QuestOverlayView as QuestOverlayViewT
} from '@shared/quests/questOverlayView'
import { OverlayHeader } from './OverlayHeader'
import { FOOTER_ROW, OverlayContent } from './overlayScale'
import { QuestOverlayRowLine } from './questOverlayRow'
import { TextScaleStepper } from './TextScaleStepper'
import { type OverlayChrome, useOverlayChrome } from './useOverlayChrome'
import { OVERLAY_FONT } from '../../../shared/overlayFont'

/** A quest gold, apart from the meters' darker gold and the other windows' accents. */
const ACCENT = '#e2c96b'
const ACCENT_BG = 'rgba(226,201,107,0.2)'
const DIM = 'rgba(255,255,255,0.5)'
const EDGE = 'rgba(255,255,255,0.18)'

function readStored<T>(key: string, parse: (raw: string | null) => T, fallback: T): T {
  try {
    return parse(localStorage.getItem(key))
  } catch {
    return fallback
  }
}

/** A value the main window keeps in shared storage, kept current by the `storage` event. */
function useStored<T>(key: string, parse: (raw: string | null) => T, fallback: T): T {
  const [value, setValue] = useState(() => readStored(key, parse, fallback))
  useEffect(() => {
    const onStorage = (e: StorageEvent): void => {
      if (e.key === key || e.key === null) setValue(readStored(key, parse, fallback))
    }
    window.addEventListener('storage', onStorage)
    // Read again now the listener is on: a write that landed between the first render and this
    // effect fired its event at nobody, and a payload that then never changes would stay unseen.
    setValue(readStored(key, parse, fallback))
    return () => {
      window.removeEventListener('storage', onStorage)
    }
  }, [key, parse, fallback])
  return value
}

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

/** The two switches under the title bar, while the overlay takes clicks (the Zone & loot tools row). */
function QuestTools({ sort, ready, set, noDrag }: { sort: QuestOverlaySort; ready: boolean; set: (v: { sort?: QuestOverlaySort; ready?: boolean }) => void; noDrag: React.CSSProperties }): JSX.Element {
  return (
    <div style={{ ...noDrag, display: 'flex', alignItems: 'center', gap: 6, padding: '3px 8px', borderBottom: '1px solid rgba(255,255,255,0.08)', flexShrink: 0 }}>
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

function QuestList({ payload, view, sort, m, interactive }: { payload: QuestOverlayPayload; view: QuestOverlayViewT; sort: QuestOverlaySort; m: QuestMarkColors; interactive: boolean }): JSX.Element {
  const empty = questOverlayEmptyText({ loaded: payload.loaded, noCharacter: payload.noCharacter === true, plan: payload.plan, rows: payload.rows.length, shown: view.shown })
  const hidden = questOverlayHiddenText(view.hidden)
  return (
    <>
      {empty !== '' && (
        <div data-testid="quest-overlay-empty" style={{ fontSize: 10.5, color: DIM, padding: '8px 4px' }}>
          {empty}
        </div>
      )}
      {view.groups.map((g) => (
        <div key={g.label} data-testid="quest-overlay-group" data-zone={g.zone ?? ''}>
          {g.label !== '' && (
            <div data-testid="quest-overlay-zone" style={{ fontSize: 9.5, fontWeight: 700, color: ACCENT, padding: '4px 4px 1px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {g.label}
            </div>
          )}
          {g.rows.map((r, i) => (
            <QuestOverlayRowLine key={r.key} row={r} index={i} m={m} showZone={sort === 'next'} interactive={interactive} onTick={requestTick} />
          ))}
        </div>
      ))}
      {hidden !== '' && (
        <div data-testid="quest-overlay-hidden" style={{ fontSize: 9.5, color: DIM, padding: '4px 4px 2px' }}>
          {hidden}
        </div>
      )}
    </>
  )
}

export default function QuestOverlay(): JSX.Element {
  const payload = useStored(QUEST_OVERLAY_KEY, parseQuestOverlay, EMPTY_QUEST_OVERLAY)
  const m = useStored(QUEST_MARK_COLORS_KEY, readMarkColors, DEFAULT_COLORS)
  const { locked, bgAlpha, textScale, hovering, patch, toggleLock, capture, dragRegion, noDrag, config } = useOverlayChrome()
  const knobs = config?.questOverlay
  const sort = readQuestOverlaySort(knobs?.sort)
  const ready = knobs?.ready === true
  const set = (v: { sort?: QuestOverlaySort; ready?: boolean }): void => {
    patch({ questOverlay: { sort, ready, ...v } })
  }
  const view = questOverlayView(payload.rows, { sort, ready, ...(payload.zone === undefined ? {} : { here: payload.zone }) })

  return (
    <div
      data-testid="quest-overlay"
      data-sort={sort}
      data-ready={ready ? 'true' : 'false'}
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
        tail={questOverlayTail(view, ready)}
        tailTitle="Open steps of your Quests tab plan"
        iconAccentBg={ACCENT_BG}
        chrome={{ locked, hovering, dragRegion, noDrag, toggleLock, capture }}
      />
      {!locked && <QuestTools sort={sort} ready={ready} set={set} noDrag={noDrag} />}

      <OverlayContent textScale={textScale} testId="quest-overlay-rows" locked={locked} capture={capture}>
        <QuestList payload={payload} view={view} sort={sort} m={m} interactive={!locked} />
      </OverlayContent>

      {!locked && <QuestFooter bgAlpha={bgAlpha} textScale={textScale} patch={patch} noDrag={noDrag} />}
    </div>
  )
}
