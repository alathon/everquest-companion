// ZoneLootTools — the Zone & loot overlay's filter box, sort, chip pill and stat-tier slider (owner,
// mockup revision 7; the sort and the pill 2026-11-28). Shown while the overlay takes clicks
// (unpinned, or pinned in interact mode).
//
// THE PILL (owner, 2026-11-28: one rounded chip in sections, "like Doctor Mario's two-tone pills"):
// `[ Raid | Rare | Trash | Drops | Categories | Stats ]`, each section its own on/off toggle with the
// sort switch's pressed look. It is drawn as two halves that join into one pill while the tools row
// is wide enough (the default 330 px window is); narrower, the `@container` rule below rounds each
// half and the second wraps under the first as its own pill, so no text shrinks. A wider overlay font
// that overflows still wraps the second half (the halves are separate flex items). No hover text:
// aria-labels only (the 2026-08-16 rule, tests/overlayTooltipPolicy.test.mts).

import type { JSX, ReactNode } from 'react'
import { ZONE_LOOT_SORTS, ZONE_LOOT_TIERS, type ZoneLootConfig, type ZoneLootSort } from '@shared/zoneLoot'

const TIER_TONE = ['#ff7a7a', '#ffb36b', '#f2d14b', '#7fd18b', '#8ec5ff', '#9aa0a6']
const ACCENT = '#ef9f76'
const EDGE = 'rgba(255,255,255,0.18)'

/**
 * The pill's box, in a stylesheet because the join depends on the row's width (a container query),
 * which an inline style cannot say. 240 px: the whole pill measured 234 px at the default overlay
 * font (2026-11-28, e2e), and the tools row is 312 px inside at the default 330 px window; the e2e
 * checks it is one line there, and that a narrower row splits it into two rounded pills.
 */
const PILL_CSS = `
.zl-tools { container: zl-tools / inline-size; grid-template-columns: minmax(0, 1fr); }
.zl-chips { display: flex; flex-wrap: wrap; align-items: stretch; row-gap: 4px; min-width: 0; }
.zl-pill { display: flex; flex-shrink: 0; border: 1px solid ${EDGE}; border-radius: 4px; overflow: hidden; }
.zl-pill-a { border-right: none; border-top-right-radius: 0; border-bottom-right-radius: 0; }
.zl-pill-b { border-top-left-radius: 0; border-bottom-left-radius: 0; }
.zl-ooe { margin-left: 4px; }
@container zl-tools (max-width: 240px) {
  .zl-pill-a { border-right: 1px solid ${EDGE}; border-radius: 4px; margin-right: 4px; }
  .zl-pill-b { border-radius: 4px; }
}
`

type PillKey = 'raidOnly' | 'rareOnly' | 'showTrash' | 'showDrops' | 'categories' | 'stats'

/** The pill's sections, in order: the list's filters, then how it is drawn. */
const PILL_A: readonly { key: PillKey; label: string; aria: string }[] = [
  { key: 'raidOnly', label: 'Raid', aria: 'Raid only: show only raid targets' },
  { key: 'rareOnly', label: 'Rare', aria: 'Rare only: show only rare drops' },
  { key: 'showTrash', label: 'Trash', aria: 'Show trash mobs' }
]
const PILL_B: readonly { key: PillKey; label: string; aria: string }[] = [
  { key: 'showDrops', label: 'Drops', aria: "Show each mob's drops" },
  { key: 'categories', label: 'Categories', aria: 'Group mobs in categories' },
  { key: 'stats', label: 'Stats', aria: 'Show item stats' }
]

/** One section of a pill: an on/off button, a divider on its left unless it opens the pill. */
function Segment({
  on,
  first,
  aria,
  testid,
  onClick,
  children
}: {
  on: boolean
  first: boolean
  aria: string
  testid: string
  onClick: () => void
  children: ReactNode
}): JSX.Element {
  return (
    <button
      type="button"
      data-testid={testid}
      aria-pressed={on}
      aria-label={aria}
      onClick={onClick}
      style={{
        font: 'inherit',
        fontSize: 10,
        padding: '2px 6px',
        border: 'none',
        borderLeft: first ? 'none' : `1px solid ${EDGE}`,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        background: on ? 'rgba(239,159,118,0.2)' : 'transparent',
        color: on ? '#f2f2f2' : 'rgba(255,255,255,0.55)'
      }}
    >
      {children}
    </button>
  )
}

const SORT_LABEL: Readonly<Record<ZoneLootSort, string>> = { name: 'Name', level: 'Lvl', interaction: 'Interaction' }

/** Name | Lvl | Interaction, inside each section. Lvl again flips highest-first and lowest-first. */
function SortSwitch({ cfg, write }: { cfg: ZoneLootConfig; write: (p: Partial<ZoneLootConfig>) => void }): JSX.Element {
  const pick = (s: ZoneLootSort): void => write(s === 'level' && cfg.sort === 'level' ? { levelAsc: !cfg.levelAsc } : { sort: s })
  const aria = (s: ZoneLootSort): string =>
    s === 'name' ? 'Sort by name' : s === 'interaction' ? 'Sort by your latest con, kill or trade' : `Sort by level, ${cfg.levelAsc ? 'lowest' : 'highest'} first`
  return (
    <div role="group" aria-label="Sort mobs" className="zl-pill">
      {ZONE_LOOT_SORTS.map((s, i) => {
        const on = cfg.sort === s
        return (
          <Segment key={s} on={on} first={i === 0} aria={aria(s)} testid={`zone-loot-sort-${s}`} onClick={() => pick(s)}>
            {SORT_LABEL[s]}
            {s === 'level' && on ? (cfg.levelAsc ? ' ↑' : ' ↓') : ''}
          </Segment>
        )
      })}
    </div>
  )
}

/** The chip pill, and the Out of era chip after it when the zone has any. */
function Chips({ cfg, write, outOfEra }: { cfg: ZoneLootConfig; write: (p: Partial<ZoneLootConfig>) => void; outOfEra: number }): JSX.Element {
  const half = (segs: typeof PILL_A, cls: string): JSX.Element => (
    <div className={`zl-pill ${cls}`}>
      {segs.map((g, i) => (
        <Segment key={g.key} on={cfg[g.key]} first={i === 0} aria={g.aria} testid={`zone-loot-chip-${g.key}`} onClick={() => write({ [g.key]: !cfg[g.key] })}>
          {g.label}
        </Segment>
      ))}
    </div>
  )
  return (
    <div className="zl-chips" data-testid="zone-loot-pill" role="group" aria-label="Show">
      {half(PILL_A, 'zl-pill-a')}
      {half(PILL_B, 'zl-pill-b')}
      {outOfEra > 0 && (
        <div className="zl-pill zl-ooe">
          <Segment on={cfg.showOoe} first aria={`Show the ${String(outOfEra)} out-of-era mobs`} testid="zone-loot-chip-showOoe" onClick={() => write({ showOoe: !cfg.showOoe })}>
            Out of era ({String(outOfEra)})
          </Segment>
        </div>
      )}
    </div>
  )
}

export function ZoneLootTools({
  cfg,
  write,
  filter,
  onFilter,
  outOfEra,
  noDrag
}: {
  cfg: ZoneLootConfig
  write: (p: Partial<ZoneLootConfig>) => void
  filter: string
  onFilter: (q: string) => void
  outOfEra: number
  noDrag: React.CSSProperties
}): JSX.Element {
  return (
    <div className="zl-tools" style={{ ...noDrag, flexShrink: 0, display: 'grid', gap: 5, padding: '6px 8px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
      <style>{PILL_CSS}</style>
      <div style={{ display: 'flex', gap: 5, alignItems: 'stretch' }}>
        <input
          type="search"
          data-testid="zone-loot-filter"
          aria-label="Filter mobs or drops"
          placeholder="Filter mobs or drops"
          autoComplete="off"
          value={filter}
          onChange={(e) => onFilter(e.target.value)}
          style={{
            flex: '1 1 0',
            minWidth: 60,
            boxSizing: 'border-box',
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 4,
            color: '#f2f2f2',
            font: 'inherit',
            fontSize: 11,
            padding: '4px 6px'
          }}
        />
        <SortSwitch cfg={cfg} write={write} />
      </div>
      <Chips cfg={cfg} write={write} outOfEra={outOfEra} />
      {cfg.stats && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, color: 'rgba(255,255,255,0.55)' }}>
          <label htmlFor="zone-loot-tiers">Stat tiers</label>
          <input
            id="zone-loot-tiers"
            data-testid="zone-loot-tiers"
            type="range"
            min={0}
            max={ZONE_LOOT_TIERS.length - 1}
            step={1}
            value={cfg.tierMax}
            onChange={(e) => write({ tierMax: Number(e.target.value) })}
            style={{ flex: '1 1 0', minWidth: 40, accentColor: ACCENT, height: 4 }}
          />
          <span aria-hidden="true" style={{ display: 'flex', gap: 2, fontWeight: 700, fontSize: 9.5 }}>
            {ZONE_LOOT_TIERS.map((t, i) => (
              <span key={t} style={{ width: 11, textAlign: 'center', color: TIER_TONE[i], opacity: i <= cfg.tierMax ? 1 : 0.35 }}>
                {t}
              </span>
            ))}
          </span>
        </div>
      )}
    </div>
  )
}
