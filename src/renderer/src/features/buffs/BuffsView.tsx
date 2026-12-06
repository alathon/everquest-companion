import type { JSX } from 'react'
import { memo, useEffect, useMemo, useState } from 'react'
import {
  Box,
  Chip,
  Collapse,
  FormControlLabel,
  IconButton,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography
} from '@mui/material'
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh'
import AutoStoriesIcon from '@mui/icons-material/AutoStories'
import ScienceOutlinedIcon from '@mui/icons-material/ScienceOutlined'
import type { ActiveBuff, BuffsSnap, MessageOverlay, OverlayMessage, OverlayVerdict } from '@shared/types'
import { namesUpNumbersDown, sortByColumn, TABLE_SORT_KEYS, type SortValue } from '@shared/tableSort'
import { SortHeadCell } from '../../lib/SortHeadCell'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import { MESSAGE_OVERLAY_MODULE } from '@shared/buffsMessageOverlay'
import { useModule } from '../../lib/useModule'
import { LogReadInline } from '../../components/LogReadInline'
import { useBoolPref } from '../combat/useCombatPrefs'
import { ActiveRow } from './ActiveBuffRow'
import { groupKey, groupLabel } from './format'
import { PetsLink } from '../../lib/petsLink'
import { Tooltip } from '../../lib/Tooltip'
// The durations tables, their search and the allow-list box on every row (JOS-168) — split into
// their own file because this one is at the 400-code-line factoring ceiling.
import { BuffStats } from './BuffStats'
import { BuffConflicts } from './BuffConflicts'
import { useBuffAllow } from './useBuffAllow'
import { UnknownSourceSwitch } from './UnknownSourceSwitch'
import type { View } from '../../appViews'
import { setSpellSetsView } from '../spells/spellSetsViewPicks'

// Stable empty reference so hooks don't churn before hydration.
const EMPTY_BUFFS: BuffsSnap = { active: [], stats: {} }


// Verdict → chip color + label for the overlay audit table (Task #36).
const VERDICT_COLOR: Record<OverlayVerdict, 'success' | 'info' | 'error' | 'default'> = {
  verified: 'success',
  shared: 'info',
  'contradicts-wiki': 'error',
  unknown: 'default'
}
const VERDICT_LABEL: Record<OverlayVerdict, string> = {
  verified: 'verified',
  shared: 'shared',
  'contradicts-wiki': 'contradicts wiki',
  unknown: 'unknown'
}

/**
 * Diagnostics table (read-only): per-message verdicts. Collapsed behind an
 * unobtrusive icon-button — no explanatory prose, just the data.
 */
function OverlayDiagnostics(): JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: 'center' }} spacing={0.5}>
        <Box sx={{ flexGrow: 1 }} />
        <Tooltip title="Diagnostics">
          <IconButton size="small" onClick={() => setOpen((v) => !v)}>
            <ScienceOutlinedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
      {/* Unmounted while closed, so the overlay is read only while the panel is open. */}
      <Collapse in={open} unmountOnExit>
        <OverlayTable />
      </Collapse>
    </Box>
  )
}

type MessageCol = 'text' | 'role' | 'verdict' | 'n' | 'spells'
const MESSAGE_SORT: ColumnSortSpec<MessageCol> = { keys: ['text', 'role', 'verdict', 'n', 'spells'], initial: null, natural: namesUpNumbersDown<MessageCol>(['text', 'role', 'verdict', 'spells']) }
function messageValue(m: OverlayMessage, k: MessageCol): SortValue {
  if (k === 'text' || k === 'role') return m[k]
  if (k === 'verdict') return VERDICT_LABEL[m.verdict]
  return k === 'n' ? m.total : m.spells[0]?.spell
}

/** The overlay's table: its own module, apart from `buffs` (shared/buffsMessageOverlay.ts). */
function OverlayTable(): JSX.Element {
  const overlay = useModule<MessageOverlay>(MESSAGE_OVERLAY_MODULE)
  const sort = useColumnSort(TABLE_SORT_KEYS.buffMessages, MESSAGE_SORT)
  const rows = useMemo(
    // eslint-disable-next-line eqc/no-domain-munging -- JOS-459 cutover ledger item 3: no served view source answers this yet, so the renderer still derives OverlayMessage. Becomes a view descriptor when the source lands.
    () => sortByColumn((overlay?.messages ?? []).filter((m) => m.verdict !== 'unknown'), sort.sort, messageValue, (m) => m.text).slice(0, 200),
    [overlay, sort.sort]
  )
  const head = (col: MessageCol, text: string): JSX.Element => (
    <SortHeadCell col={col} state={sort} align={col === 'n' ? 'right' : undefined} testid={`buff-messages-sort-${col}`}>
      {text}
    </SortHeadCell>
  )
  return (
    <Paper variant="outlined" sx={{ mt: 1, p: 1, maxHeight: 380, overflow: 'auto' }}>
      <Table size="small" sx={{ '& td, & th': { py: 0.4, fontSize: 12 } }}>
        <TableHead>
          <TableRow>
            {head('text', 'Message')}
            {head('role', 'role')}
            {head('verdict', 'verdict')}
            {head('n', 'n')}
            {head('spells', 'spell(s) · count')}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((m) => (
            <TableRow key={`${m.role}:${m.text}`} hover>
              <TableCell sx={{ fontFamily: 'monospace', maxWidth: 320 }}>{m.text}</TableCell>
              <TableCell sx={{ color: 'text.secondary' }}>{m.role}</TableCell>
              <TableCell>
                <Chip
                  size="small"
                  variant="outlined"
                  color={VERDICT_COLOR[m.verdict]}
                  label={VERDICT_LABEL[m.verdict]}
                  sx={{ height: 16, fontSize: 10, '& .MuiChip-label': { px: 0.5 } }}
                />
              </TableCell>
              <TableCell align="right">{m.total}</TableCell>
              <TableCell sx={{ color: 'text.secondary', maxWidth: 340 }}>
                {m.verdict === 'contradicts-wiki' && m.wikiConflict ? (
                  <Tooltip title={`wiki claims: "${m.wikiConflict.wikiText}"`}>
                    <span>
                      {m.spells.map((s) => `${s.spell}:${s.count}`).join(', ')}{' '}
                      <span style={{ opacity: 0.6 }}>(wiki ≠ observed)</span>
                    </span>
                  </Tooltip>
                ) : (
                  m.spells
                    .slice(0, 8)
                    .map((s) => `${s.spell}:${s.count}`)
                    .join(', ') + (m.spells.length > 8 ? ' …' : '')
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Paper>
  )
}

/**
 * THE PERMANENT BUFFS, HIDDEN BY DEFAULT (JOS-215, owner ruling) — the tab's half of the overlay's
 * `showPermanent` switch, and deliberately NOT the same storage.
 *
 * The overlay's answer rides its per-kind `OverlayConfig` because a floating window remembers
 * everything about itself there; a tab's view preference is renderer state and lives where this
 * app's other view preferences live (the loot sort, the boss density) — one localStorage key, read
 * once. Two surfaces, two readings: the window over the game and the page you open to audit the
 * model are looked at for different reasons, and neither should silently re-scope the other.
 *
 * A MISSING KEY IS HIDDEN, which is what makes "absent" and "the default" the same fact.
 */
const SHOW_PERMANENT_KEY = 'eq.buffs.showPermanent'

/** The section header for Active: the word, and the switch for the buffs that never expire. */
function ActiveHeader({
  permanentCount,
  showPermanent,
  onToggle
}: {
  permanentCount: number
  showPermanent: boolean
  onToggle: () => void
}): JSX.Element {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
      <Typography variant="subtitle2">Active</Typography>
      {/* The chip is absent when there is nothing to reveal — a switch for an empty set would be
          the app inviting you to look at nothing. Its label carries the COUNT, which is the whole
          answer for a user who only wanted to know whether any are up. */}
      {permanentCount > 0 && (
        <Chip
          size="small"
          data-testid="buffs-show-permanent"
          variant={showPermanent ? 'filled' : 'outlined'}
          color={showPermanent ? 'warning' : 'default'}
          onClick={onToggle}
          label={`${permanentCount} permanent`}
          title={
            showPermanent
              ? 'Showing buffs that never expire. Click to hide them.'
              : 'Buffs that never expire are hidden. Click to show them.'
          }
          sx={{ height: 18, fontSize: 11 }}
        />
      )}
    </Stack>
  )
}

/** One entity's live buffs: its label, a count chip, and the row grid. Each card is handed its
 *  elapsed SECOND, which is what its memo compares (ActiveBuffRow.tsx). */
function ActiveGroup({
  label,
  buffs,
  now
}: {
  label: string
  buffs: ActiveBuff[]
  now: number
}): JSX.Element {
  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
        <Typography variant="caption" sx={{ fontWeight: 600 }}>
          {label}
        </Typography>
        {/* A summoned pet's group links to the Pet Den (owner, 2026-12-04). */}
        {buffs.some((b) => b.disposition === 'summoned') && <PetsLink text="Pet Den" testid="buffs-pets-link" />}
        <Chip
          size="small"
          variant="outlined"
          label={buffs.length}
          sx={{ height: 16, fontSize: 10, '& .MuiChip-label': { px: 0.5 } }}
        />
      </Stack>
      <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
        {buffs.map((b) => (
          <ActiveRow
            key={`${b.spell}@${b.self ? 'self' : b.target ?? '?'}`}
            buff={b}
            elapsedSec={Math.max(0, Math.floor((now - b.startedTs) / 1000))}
          />
        ))}
      </Box>
    </Box>
  )
}

/** The grouped active rows, in the order the page draws them (`activeGroups` below). */
interface ActiveGroupRows {
  key: string
  buffs: ActiveBuff[]
}

/**
 * THE ACTIVE CARDS, AND THE CLOCK THEY READ (the 2026-11-06 renderer pass; whole-app review #5).
 *
 * The 1 Hz tick used to live in BuffsView, so every second the tab was open re-rendered the whole
 * page — the header, the conflicts table, the durations block (memoized, but still diffed) — for
 * two numbers per card. The tick lives here now, in the one component whose output changes with
 * it, and only while a card is there to count down: with none, the page has no clock to redraw.
 * Memoized, so a push that left the groups alone (the allow-mode switch, a stats-only delta) does
 * not redraw the cards either.
 */
const ActiveSection = memo(function ActiveSection({ groups }: { groups: readonly ActiveGroupRows[] }): JSX.Element {
  const [now, setNow] = useState(() => Date.now())
  const ticking = groups.length > 0
  useEffect(() => {
    if (!ticking) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [ticking])
  return (
    <Stack spacing={1.5}>
      {groups.map((g) => (
        <ActiveGroup key={g.key} label={groupLabel(g.key)} buffs={g.buffs} now={now} />
      ))}
    </Stack>
  )
})

/**
 * THE MODE SWITCH, AND IT LIVES HERE RATHER THAN IN PREFERENCES (JOS-168, owner amendment
 * 2026-08-16). The 2026-08-14 design put it in Preferences; the owner moved it onto this tab,
 * beside the boxes it gives meaning to — a control that changes what every checkbox on the page
 * MEANS belongs on the page with the checkboxes.
 *
 * It is still a real preference (it is persisted in the settings store and reaches the overlay
 * windows), so only its UI home moved. OFF is the shipped answer and off is invisible: there are
 * NO boxes on the page and both timer windows draw exactly what they always drew. ON is what puts
 * the boxes on every card and durations row (owner ruling 2026-08-17: "opt-in, or no choice").
 */
function AllowModeSwitch({ optIn, onChange }: { optIn: boolean; onChange: (v: boolean) => void }): JSX.Element {
  return (
    <FormControlLabel
      control={
        <Switch
          size="small"
          checked={optIn}
          data-testid="buffs-allow-mode"
          data-opt-in={optIn ? 'true' : 'false'}
          slotProps={{ input: { 'aria-label': 'Only track buffs and debuffs I check' } }}
          onChange={(e) => {
            onChange(e.target.checked)
          }}
        />
      }
      label={
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          Only track buffs and debuffs I check
        </Typography>
      }
      sx={{ ml: 0 }}
    />
  )
}

/**
 * The pointer to the buff stacking recommender (fork #19; owner, 2026-12-04: "yes put that pointer on
 * there to redirect them"). It lives on Spells > Spell sets, so the chip writes that tab's remembered
 * picks (the Suggested pane, the Buffs chip) and switches to it; the tab reads them back as it mounts.
 * A chip in the header row, beside the count chip, with the Spells tab's own icon (owner, 2026-12-05:
 * "more obvious, maybe put it as a chip instead of a small ignored hint at the top?"); it was a
 * caption line under the header.
 */
function SpellSetsPointer({ onGo }: { onGo: (v: View) => void }): JSX.Element {
  const open = (): void => {
    setSpellSetsView({ pane: 'lines', kind: 'buff' })
    onGo('spellLines')
  }
  return (
    <Tooltip title="The buffs that stack for your class and level, best first: opens Spells > Spell sets > Buffs.">
      <Chip
        size="small"
        color="primary"
        variant="outlined"
        icon={<AutoStoriesIcon />}
        label="Best buffs for your class and level"
        onClick={open}
        data-testid="buffs-spellsets-link"
      />
    </Tooltip>
  )
}

export default function BuffsView({ onGo }: { onGo: (v: View) => void }): JSX.Element {
  const served = useModule<BuffsSnap>('buffs')
  const snap = served ?? EMPTY_BUFFS
  // The countdown clock lives in ActiveSection, with the cards that read it.

  // HIDDEN BY DEFAULT (JOS-215) — a display filter over the snapshot, never a request to the
  // model. `snap.active` keeps every row; this page just chooses which to draw.
  const [showPermanent, setShowPermanent] = useBoolPref(SHOW_PERMANENT_KEY, false)
  // eslint-disable-next-line eqc/no-domain-munging -- JOS-459 cutover ledger item 3: no served view source answers this yet, so the renderer still derives ActiveBuff. Becomes a view descriptor when the source lands.
  const permanentCount = useMemo(() => snap.active.filter((b) => b.permanent === true).length, [snap.active])
  const active = useMemo(
    // eslint-disable-next-line eqc/no-domain-munging -- JOS-459 cutover ledger item 3: no served view source answers this yet, so the renderer still derives ActiveBuff. Becomes a view descriptor when the source lands.
    () => (showPermanent ? snap.active : snap.active.filter((b) => b.permanent !== true)),
    [snap.active, showPermanent]
  )
  // eslint-disable-next-line eqc/no-domain-munging -- JOS-459 cutover ledger item 3: no served view source answers this yet, so the renderer still derives BuffStat. Becomes a view descriptor when the source lands.
  const minedCount = Object.values(snap.stats).filter((s) => s.n > 0).length
  // THE ALLOW-LIST'S MODE (JOS-168). The verdicts themselves are read by each checkbox from the
  // same one-per-window store, so this page only needs the switch's own half.
  const { prefs: allow, setOptIn } = useBuffAllow(window.eq)

  // PRIORITY layout (Task #35): "Your buffs" (self) FIRST, then one group per bound entity
  // sorted by liveliness/recency (most-recently-refreshed entity first — the current pet
  // naturally tops this). Buff vs debuff is a per-row style (classAccent), not a group.
  const activeGroups = useMemo<ActiveGroupRows[]>(() => {
    const byKey = new Map<string, ActiveBuff[]>()
    for (const b of active) {
      const k = groupKey(b)
      const list = byKey.get(k)
      if (list) list.push(b)
      else byKey.set(k, [b])
    }
    const recency = (list: ActiveBuff[]): number => Math.max(...list.map((b) => b.startedTs))
    return [...byKey.entries()]
      .sort((a, b) => {
        if (a[0] === 'self') return -1 // self always first
        if (b[0] === 'self') return 1
        return recency(b[1]) - recency(a[1]) // then most-recent entity first
      })
      .map(([key, list]) => ({
        key,
        // eslint-disable-next-line eqc/no-domain-munging -- JOS-459 cutover ledger item 3: no served view source answers this yet, so the renderer still derives ActiveBuff. Becomes a view descriptor when the source lands.
        buffs: [...list].sort((x, y) => x.startedTs - y.startedTs)
      }))
  }, [active])
  return (
    <Stack spacing={2}>
      <Box>
        <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }} spacing={1}>
          <AutoFixHighIcon color="primary" />
          <Typography variant="h6">Buffs</Typography>
          {/* THE MODEL'S COUNT, not the drawn one (JOS-215): this chip summarizes what the app
              believes is up, and the permanent switch below decides what this page draws. A
              header that shrank when you hid a section would be reporting a preference as a fact. */}
          <Chip
            size="small"
            variant="outlined"
            label={`${snap.active.length} active · ${minedCount} tracked`}
          />
          <SpellSetsPointer onGo={onGo} />
          <Box sx={{ flexGrow: 1 }} />
          {/* THE MODE, at the top of the tab (JOS-168) — what every checkbox below it means. Beside it
              the engine's own switch for buffs no cast line anchored (fork PR #23). */}
          <UnknownSourceSwitch />
          <AllowModeSwitch optIn={allow.optIn} onChange={setOptIn} />
        </Stack>
      </Box>

      <Box>
        <ActiveHeader
          permanentCount={permanentCount}
          showPermanent={showPermanent}
          onToggle={() => setShowPermanent(!showPermanent)}
        />
        {active.length === 0 ? (
          <LogReadInline module="buffs" served={served !== null}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              No active buffs.
            </Typography>
          </LogReadInline>
        ) : (
          <ActiveSection groups={activeGroups} />
        )}
      </Box>

      <BuffConflicts />

      <BuffStats stats={snap.stats} />

      <OverlayDiagnostics />
    </Stack>
  )
}
