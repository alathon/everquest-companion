// SpellSetOverlay - the Spell set overlay, BETA (owner, 2026-11-29, fork #13: "make this weird
// overlay spell thing for that guy as in beta also"): the Spells > Lines tab's suggested set over
// the game, so a full-screen player can memorize it from his spellbook without alt-tabbing. Each
// gem is its number, icon, name and level, and the rank the log saw it at ("Frost Shock (rank IV)";
// owner, 2026-11-30, hidden by the footer's Rank toggle, one setting with the Lines tab's checkbox:
// useSpellSetShowRanks.ts); Buffs / Heals / Damage, the header's picker, picks which set is shown.
//
// IT DERIVES NOTHING. The main window works the three sets out with the Lines tab's classes and
// level and the tab's own ranking (features/spells/useSpellSetOverlayFeed.ts) and writes them into
// the storage this window shares with it (shared/spellSetOverlay.ts); this file reads them, follows
// the `storage` event, and keeps its own kind pick. READ ONLY: nothing is written to the game.
//
// MUI-FREE, plain divs and inline styles, like every file in this bundle.

import { type JSX, useEffect, useState } from 'react'
import { BG_ALPHA_MAX, BG_ALPHA_MIN, BG_ALPHA_STEP } from '@shared/overlayBgAlpha'
import type { SuggestKind } from '@shared/spellSetSuggest'
import {
  EMPTY_SPELL_SET_OVERLAY,
  SPELL_SET_OVERLAY_KEY,
  SPELL_SET_OVERLAY_KINDS,
  SPELL_SET_OVERLAY_KIND_KEY,
  parseSpellSetOverlay,
  parseSpellSetOverlayKind,
  type SpellSetOverlayGem,
  type SpellSetOverlayPayload
} from '@shared/spellSetOverlay'
import { OverlayHeader } from './OverlayHeader'
import type { OverlaySelectRow } from './OverlaySelect'
import { FOOTER_ROW, OverlayContent } from './overlayScale'
import { TextScaleStepper } from './TextScaleStepper'
import { type OverlayChrome, useOverlayChrome } from './useOverlayChrome'
import { OVERLAY_FONT } from '../../../shared/overlayFont'
import { romanRank } from '@shared/spellLines'
import { useSpellSetShowRanks } from '../features/spells/useSpellSetShowRanks'

/** A spell-gem blue, apart from the Wiki Gaps violet and the meters' gold. */
const ACCENT = '#7cc4ff'
const ACCENT_BG = 'rgba(124,196,255,0.2)'
const DIM = 'rgba(255,255,255,0.5)'
const UNSEEN = '#f0b45a'

function readStored(): SpellSetOverlayPayload {
  try {
    return parseSpellSetOverlay(localStorage.getItem(SPELL_SET_OVERLAY_KEY))
  } catch {
    return EMPTY_SPELL_SET_OVERLAY
  }
}

function readKind(): SuggestKind {
  try {
    return parseSpellSetOverlayKind(localStorage.getItem(SPELL_SET_OVERLAY_KIND_KEY))
  } catch {
    return 'buff'
  }
}

/** The sets the main window last wrote, kept current by the `storage` event it fires here. */
function useSpellSetOverlaySets(): SpellSetOverlayPayload {
  const [payload, setPayload] = useState(readStored)
  useEffect(() => {
    const onStorage = (e: StorageEvent): void => {
      if (e.key === SPELL_SET_OVERLAY_KEY || e.key === null) setPayload(readStored())
    }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  return payload
}

/** The Buffs / Heals / Damage pick, remembered in this window's storage. */
function useKindPick(): [SuggestKind, (k: SuggestKind) => void] {
  const [kind, setKind] = useState(readKind)
  const pick = (k: SuggestKind): void => {
    setKind(k)
    try {
      localStorage.setItem(SPELL_SET_OVERLAY_KIND_KEY, k)
    } catch {
      // Storage refused: the pick lasts until the window closes.
    }
  }
  return [kind, pick]
}

/** The gem's icon from the player's own install, an empty box of the same size without one. */
function GemIcon({ iconId }: { iconId?: number }): JSX.Element {
  const [failed, setFailed] = useState(false)
  const box: React.CSSProperties = { width: 16, height: 16, flexShrink: 0, alignSelf: 'center' }
  if (iconId === undefined || failed) return <span style={box} />
  return (
    <img
      src={`eqimg://spell/${String(iconId)}`}
      alt=""
      onError={() => {
        setFailed(true)
      }}
      style={{ ...box, imageRendering: 'pixelated' }}
    />
  )
}

/** "Frost Shock (rank IV)" when a rank above base was seen and ranks are shown. */
function gemName(gem: SpellSetOverlayGem, showRank: boolean): string {
  return showRank && gem.rank !== undefined ? `${gem.name} (rank ${romanRank(gem.rank)})` : gem.name
}

/** One gem, one line: number, icon, name (with its seen rank), level. */
function GemLine({ gem, n, showRank }: { gem: SpellSetOverlayGem; n: number; showRank: boolean }): JSX.Element {
  return (
    <div
      data-testid="spell-set-overlay-gem"
      style={{ display: 'flex', alignItems: 'baseline', gap: 6, padding: '1px 2px', whiteSpace: 'nowrap', overflow: 'hidden' }}
    >
      <span style={{ flexShrink: 0, minWidth: 14, fontSize: 9.5, color: DIM, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
        {String(n)}
      </span>
      <GemIcon iconId={gem.iconId} />
      {/* overlays carry no tooltip (JOS-358): a spell the log never showed is amber with a "?" */}
      <span style={{ flexShrink: 1, minWidth: 0, fontSize: 11, color: gem.seen === false ? UNSEEN : '#f2f2f2', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {gem.seen === false ? `${gemName(gem, showRank)} ?` : gemName(gem, showRank)}
      </span>
      <span style={{ flexShrink: 0, fontSize: 9.5, color: DIM, fontVariantNumeric: 'tabular-nums' }}>{`L${String(gem.level)}`}</span>
    </div>
  )
}

/** Buffs / Heals / Damage as the header's own picker, which answers while pinned too (the XP
 *  overlay's slice picker). */
function kindRows(payload: SpellSetOverlayPayload): OverlaySelectRow[] {
  return SPELL_SET_OVERLAY_KINDS.map((k) => ({
    value: k.kind,
    label: k.label,
    rate: payload.loaded && payload.classes !== '' ? `${String(payload.sets[k.kind].gems.length)} gems` : '',
    timing: '',
    live: false
  }))
}

/** The footer's Rank toggle: lit while ranks are shown. No tooltip in the footer (JOS-358); an aria name. */
function RankToggle({ on, set }: { on: boolean; set: (show: boolean) => void }): JSX.Element {
  return (
    <button
      type="button"
      aria-label={on ? 'Hide ranks' : 'Show ranks'}
      aria-pressed={on}
      data-testid="spell-set-overlay-ranks"
      onClick={() => {
        set(!on)
      }}
      style={{
        background: on ? ACCENT_BG : 'rgba(255,255,255,0.06)',
        color: on ? ACCENT : DIM,
        border: `1px solid ${on ? `${ACCENT}66` : 'rgba(255,255,255,0.12)'}`,
        borderRadius: 4,
        padding: '1px 5px',
        flexShrink: 0,
        whiteSpace: 'nowrap',
        cursor: 'pointer',
        fontSize: 10,
        lineHeight: 1.4
      }}
    >
      Rank
    </button>
  )
}

function SpellSetFooter({
  bgAlpha,
  textScale,
  patch,
  noDrag,
  ranks
}: {
  bgAlpha: number
  textScale: number
  patch: OverlayChrome['patch']
  noDrag: React.CSSProperties
  ranks: { on: boolean; set: (show: boolean) => void }
}): JSX.Element {
  return (
    <div style={{ ...FOOTER_ROW, ...noDrag, gap: 6 }}>
      <RankToggle on={ranks.on} set={ranks.set} />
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

/** Why the list is empty: no sets yet, no classes, or nothing for this kind. */
function emptyText(payload: SpellSetOverlayPayload, label: string): string {
  if (!payload.loaded) return 'Waiting for the spell list. Open Spells > Lines once if this stays.'
  if (payload.classes === '') return 'Pick your classes on Spells > Lines, or this fills in once the log has named your loadout.'
  return `No ${label.toLowerCase()} spell for these classes at this level that the app can rank.`
}

export default function SpellSetOverlay(): JSX.Element {
  const payload = useSpellSetOverlaySets()
  const [kind, pick] = useKindPick()
  const { locked, bgAlpha, textScale, hovering, patch, toggleLock, capture, dragRegion, noDrag } = useOverlayChrome()
  const set = payload.sets[kind]
  const label = SPELL_SET_OVERLAY_KINDS.find((k) => k.kind === kind)?.label ?? 'Buffs'
  const [showRanks, setShowRanks] = useSpellSetShowRanks()
  const who = payload.classes === '' ? '' : `${payload.classes} ${String(payload.level)}${payload.undead === true ? ', undead' : ''}`

  return (
    <div
      data-testid="spell-set-overlay"
      data-kind={kind}
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: OVERLAY_FONT,
        color: '#f2f2f2',
        background: `rgba(14,17,21,${bgAlpha})`,
        border: locked ? '1px solid rgba(255,255,255,0.04)' : `1px solid ${ACCENT}66`,
        borderRadius: 8,
        boxSizing: 'border-box',
        overflow: 'hidden'
      }}
    >
      <OverlayHeader
        tag="BETA"
        title={`Spell set: ${label}`}
        titleColor={ACCENT}
        tail={who === '' ? undefined : who}
        tailTitle="The classes and level of the Spells > Lines tab, and its Undead box when ticked. Memorize these in game by hand; the app changes nothing there."
        iconAccentBg={ACCENT_BG}
        select={{ rows: kindRows(payload), value: kind, onChange: (v) => pick(parseSpellSetOverlayKind(v)), accent: ACCENT }}
        chrome={{ locked, hovering, dragRegion, noDrag, toggleLock, capture }}
      />

      <OverlayContent textScale={textScale} testId="spell-set-overlay-gems" locked={locked} capture={capture}>
        {set.gems.length === 0 ? (
          <div data-testid="spell-set-overlay-empty" style={{ fontSize: 10.5, color: DIM, padding: '8px 2px' }}>
            {emptyText(payload, label)}
          </div>
        ) : (
          set.gems.map((g, i) => <GemLine key={g.name} gem={g} n={i + 1} showRank={showRanks} />)
        )}
      </OverlayContent>

      {!locked && <SpellSetFooter bgAlpha={bgAlpha} textScale={textScale} patch={patch} noDrag={noDrag} ranks={{ on: showRanks, set: setShowRanks }} />}
    </div>
  )
}
