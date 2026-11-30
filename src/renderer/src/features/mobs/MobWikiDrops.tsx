// MobWikiDrops — the wiki drop database's numbers on the mob page, NEXT TO the page's own per-kill
// figures (owner, 2026-11-29: "sure we can consume that data, just as long as we don't lose value";
// requirements/drop-db-submit.md). The player's own "seen by you · N% per kill" stays the headline;
// the wiki's figure follows it in grey and says what it is: "Wiki: 12% of 340 reported drops", a
// share of reported loot, never a chance per kill (shared/wikiDrops.ts). Main reads, caches and folds
// the figures; this file only renders them.
//
// Asked only while the player's switch is on (Preferences > Loot to the wiki; off by default). Off,
// the page says so in one line with a "Show them" link that turns the switch on: the player's click.

import { type JSX, useEffect, useState } from 'react'
import { Box, Divider, Typography } from '@mui/material'
import type { WikiDropShares, WikiDropsReply, WikiShare } from '@shared/wikiDrops'
import { Tooltip } from '../../lib/Tooltip'
import { DropRow, type OpenItem } from './MobDropRow'

/** The figures as the drop rows look them up: by counting key, with the zones they counted. */
export interface WikiView {
  shares: WikiDropShares
  byKey: Map<string, WikiShare>
}

export interface WikiDropsState {
  /** null until main has answered whether the switch is on. */
  on: boolean | null
  reply: WikiDropsReply | null
  view: WikiView | null
  turnOn: () => void
}

/**
 * The switch, then (when it is on and the page's lookup has settled) one read for this mob's name
 * and its wiki page title. Main caches each answer for a day, so reopening the page asks nothing.
 */
export function useWikiDrops(mob: string, page: string | undefined, zone: string | undefined, ready: boolean): WikiDropsState {
  const [on, setOn] = useState<boolean | null>(null)
  const [reply, setReply] = useState<WikiDropsReply | null>(null)
  useEffect(() => {
    let alive = true
    void window.eq
      .wikiDropsOn()
      .then((v) => {
        if (alive) setOn(v)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])
  useEffect(() => {
    setReply(null)
    if (on !== true || !ready) return
    let alive = true
    void window.eq
      .wikiDropsRead(page !== undefined && page !== mob ? [mob, page] : [mob], zone)
      .then((r) => {
        if (alive) setReply(r)
      })
      .catch(() => {
        if (alive) setReply({ state: 'unavailable' })
      })
    return () => {
      alive = false
    }
  }, [mob, page, zone, on, ready])
  const turnOn = (): void => {
    void window.eq.setWikiDropsOn(true).then(setOn).catch(() => undefined)
  }
  const view =
    reply?.state === 'ok' ? { shares: reply.shares, byKey: new Map(reply.shares.items.map((s) => [s.key, s] as const)) } : null
  return { on, reply, view, turnOn }
}

const quiet = { color: 'text.disabled', display: 'block', mb: 0.5 } as const

function zonesText(s: WikiDropShares): string {
  const named = s.zones.length > 0 ? ` in ${s.zones.join(', ')}` : ''
  const more = s.otherZones > 0 ? ` (+${s.otherZones} other zone${s.otherZones === 1 ? '' : 's'})` : ''
  return named + more
}

/** Off, with the link that turns the switch on. */
function WikiDropsOff({ turnOn }: { turnOn: () => void }): JSX.Element {
  return (
    <Typography variant="caption" sx={quiet} data-testid="mob-wiki-drops-off">
      Wiki drop numbers are off.{' '}
      <Tooltip title="Asks the wiki's drop database about each mob page you open, once a day at most">
        <Box
          component="span"
          role="button"
          tabIndex={0}
          onClick={turnOn}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') turnOn()
          }}
          sx={{ color: 'primary.main', cursor: 'pointer', textDecoration: 'underline dotted' }}
        >
          Show them
        </Box>
      </Tooltip>
    </Typography>
  )
}

/** One line under the Drops heading: off with its link, asking, unreachable, nothing yet, or the total. */
export function WikiDropsCaption({ state }: { state: WikiDropsState }): JSX.Element | null {
  const { on, reply, view } = state
  if (on === null) return null
  if (!on) return <WikiDropsOff turnOn={state.turnOn} />
  if (reply === null) return <Typography variant="caption" sx={quiet}>Asking the wiki&apos;s drop database…</Typography>
  if (reply.state === 'unavailable') return <Typography variant="caption" sx={quiet}>The wiki&apos;s drop database could not be reached.</Typography>
  if (view === null || view.shares.total === 0) {
    return <Typography variant="caption" sx={quiet}>The wiki&apos;s drop database has no loot reported off this mob yet.</Typography>
  }
  return (
    <Tooltip title="Loot every player sent to the wiki, counted per drop: a share of reported loot, not a chance per kill">
      <Typography variant="caption" sx={{ ...quiet, color: 'text.secondary' }} data-testid="mob-wiki-drops-total">
        Wiki drop database: {view.shares.total.toLocaleString('en-US')} reported drops{zonesText(view.shares)}
      </Typography>
    </Tooltip>
  )
}

/** Items the wiki's database has for this mob that neither its page nor your history lists. */
export function WikiOnlySection({
  view,
  listed,
  onOpenItem
}: {
  view: WikiView | null
  /** counting keys the page's table and your history already show */
  listed: ReadonlySet<string>
  onOpenItem: OpenItem
}): JSX.Element | null {
  if (!view?.shares.items.some((s) => !listed.has(s.key))) return null
  return (
    <>
      <Divider sx={{ my: 1.5 }} />
      <Typography variant="subtitle2" gutterBottom>
        Reported to the wiki{' '}
        <Typography component="span" variant="caption" sx={{ color: 'text.secondary' }}>
          (not on the wiki page or in your loot)
        </Typography>
      </Typography>
      <Box sx={{ mb: 2 }} data-testid="mob-wiki-only">
        {/* Main sends every item, most reported first; the ones the sections above show are skipped here. */}
        {view.shares.items.map((s) =>
          listed.has(s.key) ? null : (
            <DropRow key={s.key} item={s.item} wiki={s} wikiZones={view.shares.zones} onOpenItem={onOpenItem} />
          )
        )}
      </Box>
    </>
  )
}
