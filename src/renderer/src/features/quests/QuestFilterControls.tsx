// quests/QuestFilterControls.tsx — the browse screen's filter row (start zone, class, faction, level)
// and its chips (Favorites only, My classes, Epic quests, Repeatable, Gives exp, Zone I'm in, Era, Has steps).
// The Era chip is the app-wide era control; the Era menu that sat in the row as well was dropped (2026-12-12).

import { EraFilterChip } from '../../components/EraFilterChip'
import { type JSX, memo } from 'react'
import { Box, Button, Chip, MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { ClassAbbr } from '@shared/classCombo'
import { QUEST_CLASS_OPTIONS, type QuestFacetOption, type QuestFacets, type QuestFilters } from '@shared/quests/questBrowse'

type SetFilters = (patch: Partial<QuestFilters>) => void

function FacetSelect({ label, value, options, onChange, testId }: { label: string; value: string; options: readonly QuestFacetOption[]; onChange: (v: string) => void; testId: string }): JSX.Element {
  // A stored pick the data no longer offers still shows, so it can be cleared.
  const known = value === '' || options.some((o) => o.value === value)
  return (
    <TextField select size="small" label={label} value={value} onChange={(e) => onChange(e.target.value)} slotProps={{ htmlInput: { 'data-testid': testId } }} fullWidth>
      <MenuItem value="">Any</MenuItem>
      {!known && <MenuItem value={value}>{value}</MenuItem>}
      {options.map((o) => (
        <MenuItem key={o.value} value={o.value}>
          {o.label} ({o.count})
        </MenuItem>
      ))}
    </TextField>
  )
}

const levelOf = (s: string): number | null => {
  const n = Number.parseInt(s, 10)
  return Number.isFinite(n) && n > 0 ? Math.min(n, 99) : null
}

function LevelRange({ f, set }: { f: QuestFilters; set: SetFilters }): JSX.Element {
  const box = (key: 'minLevel' | 'maxLevel', label: string): JSX.Element => (
    <TextField
      size="small"
      type="number"
      label={label}
      value={f[key] ?? ''}
      onChange={(e) => set({ [key]: levelOf(e.target.value) })}
      slotProps={{ htmlInput: { min: 1, max: 99, 'data-testid': `quests-level-${key === 'minLevel' ? 'min' : 'max'}` } }}
      sx={{ flex: 1 }}
    />
  )
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
      {box('minLevel', 'Min lvl')}
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        -
      </Typography>
      {box('maxLevel', 'Max lvl')}
    </Stack>
  )
}

/** The four menus (the level range one of them), in a grid that wraps to the window. */
export const QuestFilterRow = memo(function QuestFilterRow({ f, facets, set }: { f: QuestFilters; facets: QuestFacets; set: SetFilters }): JSX.Element {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 1, my: 1.25 }}>
      <FacetSelect label="Start zone" value={f.zone} options={facets.zones} onChange={(zone) => set({ zone })} testId="quests-filter-zone" />
      <TextField select size="small" label="Class" value={f.cls} onChange={(e) => set({ cls: e.target.value })} slotProps={{ htmlInput: { 'data-testid': 'quests-filter-class' } }} fullWidth>
        <MenuItem value="">Any</MenuItem>
        {QUEST_CLASS_OPTIONS.map((c) => (
          <MenuItem key={c.abbr} value={c.abbr}>
            {c.name}
          </MenuItem>
        ))}
      </TextField>
      <FacetSelect label="Faction" value={f.faction} options={facets.factions} onChange={(faction) => set({ faction })} testId="quests-filter-faction" />
      <LevelRange f={f} set={set} />
    </Box>
  )
})

function FlagChip({ label, on, onClick, title, testId, disabled = false }: { label: string; on: boolean; onClick: () => void; title?: string; testId: string; disabled?: boolean }): JSX.Element {
  const chip = (
    <Chip
      label={label}
      size="small"
      variant={on ? 'filled' : 'outlined'}
      color={on ? 'secondary' : 'default'}
      onClick={onClick}
      title={disabled ? undefined : title}
      disabled={disabled}
      data-testid={testId}
      aria-pressed={on}
    />
  )
  // a disabled chip takes no pointer events: the wrapper carries the reason
  return disabled ? <span title={title}>{chip}</span> : chip
}

/** "Zone I'm in" (owner, relayed 2026-12-02: "you can add a 'zone I'm in' to the app's Quests tab"):
 *  names the zone while on; disabled, with the reason, while the app does not know the zone. */
function HereChip({ on, here, onClick }: { on: boolean; here: string | undefined; onClick: () => void }): JSX.Element {
  const known = here !== undefined
  return (
    <FlagChip
      label={on && known ? `In ${here}` : "Zone I'm in"}
      on={on && known}
      onClick={onClick}
      title={known ? `Quests with something to do in ${here}: the giver is there, or a step is` : 'The app does not know your zone yet: it reads it from your log when you zone'}
      testId="quests-chip-here"
      disabled={!known}
    />
  )
}

/** The chips, and a reset when anything narrows the list. */
export const QuestFlagChips = memo(function QuestFlagChips({ f, set, myClasses, active, onClear, notInGame = 0, here }: { f: QuestFilters; set: SetFilters; myClasses: readonly ClassAbbr[]; active: boolean; onClear: () => void; /** rows the default hides (questBrowse `notInGame`) */ notInGame?: number; /** the player's zone; undefined while unknown */ here?: string }): JSX.Element {
  const mineTitle = myClasses.length > 0 ? `Quests for ${myClasses.join(' / ')}, the classes this character runs` : 'No classes seen in your log yet: play a while and this turns on'
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
      <FlagChip label="Favorites only" on={f.favorites} onClick={() => set({ favorites: !f.favorites })} title="Only the quests you starred as favorites" testId="quests-chip-favorites" />
      <FlagChip label="My classes" on={f.mine} onClick={() => set({ mine: !f.mine })} title={mineTitle} testId="quests-chip-mine" disabled={myClasses.length === 0 && !f.mine} />
      <FlagChip label="Epic quests" on={f.epic} onClick={() => set({ epic: !f.epic })} testId="quests-chip-epic" />
      <FlagChip label="Repeatable" on={f.repeatable} onClick={() => set({ repeatable: !f.repeatable })} testId="quests-chip-repeatable" />
      <FlagChip label="Gives exp" on={f.exp} onClick={() => set({ exp: !f.exp })} testId="quests-chip-exp" />
      <HereChip on={f.hereOnly} here={here} onClick={() => set({ hereOnly: !f.hereOnly })} />
      <EraFilterChip tab="quests" later={f.later === true} onLater={(later) => set({ later })} />
      <FlagChip label="Has steps" on={f.steps} onClick={() => set({ steps: !f.steps })} title="Quests whose wiki page lists its steps" testId="quests-chip-steps" />
      <FlagChip label={notInGame > 0 ? `Show not in game (${String(notInGame)})` : 'Show not in game'} on={f.showWikiDeleted === true} onClick={() => set({ showWikiDeleted: f.showWikiDeleted !== true })} title="Also list the pages the wiki marks for deletion with a reason (most are no longer in game); remembered" testId="quests-chip-not-in-game" />
      {active && (
        <Button size="small" onClick={onClear} data-testid="quests-clear-filters">
          Clear filters
        </Button>
      )}
    </Stack>
  )
})
