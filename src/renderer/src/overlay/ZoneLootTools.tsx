// ZoneLootTools — the Zone & loot overlay's filter box, sort, chips and stat-tier slider (owner,
// mockup revision 7; the sort 2026-11-28). Shown while the overlay takes clicks (unpinned, or
// pinned in interact mode).

import type { JSX } from 'react'
import { ZONE_LOOT_SORTS, ZONE_LOOT_TIERS, type ZoneLootConfig, type ZoneLootSort } from '@shared/zoneLoot'

const TIER_TONE = ['#ff7a7a', '#ffb36b', '#f2d14b', '#7fd18b', '#8ec5ff', '#9aa0a6']
const ACCENT = '#ef9f76'

type ChipKey = 'raidOnly' | 'hideTrash' | 'showOoe' | 'showDrops' | 'rareOnly' | 'stats'

function Chip({ label, on, testid, onClick }: { label: string; on: boolean; testid: string; onClick: () => void }): JSX.Element {
  return (
    <button
      type="button"
      data-testid={testid}
      aria-pressed={on}
      onClick={onClick}
      style={{
        font: 'inherit',
        fontSize: 10,
        padding: '2px 7px',
        borderRadius: 10,
        cursor: 'pointer',
        border: `1px solid ${on ? 'rgba(239,159,118,0.55)' : 'rgba(255,255,255,0.18)'}`,
        background: on ? 'rgba(239,159,118,0.2)' : 'transparent',
        color: on ? '#f2f2f2' : 'rgba(255,255,255,0.55)'
      }}
    >
      {label}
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
    <div role="group" aria-label="Sort mobs" style={{ display: 'flex', flexShrink: 0, border: '1px solid rgba(255,255,255,0.18)', borderRadius: 4, overflow: 'hidden' }}>
      {ZONE_LOOT_SORTS.map((s) => {
        const on = cfg.sort === s
        return (
          <button
            key={s}
            type="button"
            data-testid={`zone-loot-sort-${s}`}
            aria-pressed={on}
            aria-label={aria(s)}
            onClick={() => pick(s)}
            style={{
              font: 'inherit',
              fontSize: 10,
              padding: '2px 5px',
              border: 'none',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              background: on ? 'rgba(239,159,118,0.2)' : 'transparent',
              color: on ? '#f2f2f2' : 'rgba(255,255,255,0.55)'
            }}
          >
            {SORT_LABEL[s]}
            {s === 'level' && on ? (cfg.levelAsc ? ' ↑' : ' ↓') : ''}
          </button>
        )
      })}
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
  const chip = (key: ChipKey, label: string): JSX.Element => (
    <Chip key={key} label={label} on={cfg[key]} testid={`zone-loot-chip-${key}`} onClick={() => write({ [key]: !cfg[key] })} />
  )
  return (
    <div style={{ ...noDrag, flexShrink: 0, display: 'grid', gap: 5, padding: '6px 8px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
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
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {chip('raidOnly', 'Raid only')}
        {chip('hideTrash', 'Hide trash')}
        {outOfEra > 0 && chip('showOoe', `Out of era (${String(outOfEra)})`)}
        {chip('showDrops', 'Show drops')}
        {chip('rareOnly', 'Rare only')}
        {chip('stats', 'Stats')}
      </div>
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
