// The Gaps tab's Days back (default 60) says what it keeps off the list (owner, 2026-12-15: nothing is hidden
// without a way back): "N hidden: older than 60 days · Show", and Show sets Days back just far enough to bring the
// counted rows back.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { GapRow, GapsSnap } from '../src/shared/gaps'
import { cutoffOf, gapsSince } from '../src/shared/gapsAllCharacters'
import { playerNames } from '../src/shared/gapPlayers'
import { daysHiddenRows, daysToShow, outsideWindow } from '../src/shared/gapsDaysHidden'

const row = (domain: GapRow['domain'], name: string, last: string): GapRow => ({
  domain,
  name,
  kinds: ['looted'],
  count: 1,
  first: last,
  last,
  details: { samples: [] }
})

const snap = (rows: GapRow[]): GapsSnap => ({ rows, totals: {} }) as unknown as GapsSnap

const TODAY = new Date(2026, 11, 16, 9, 30)
const CUT = cutoffOf(60, new Date(2026, 11, 16))

const LIVE = snap([
  row('item', 'Old Ring', '2026-09-01 10:00:00'),
  row('item', 'New Ring', '2026-12-10 10:00:00'),
  row('mob', 'Kamas', '2026-08-01 10:00:00'),
  row('mob', 'a kobold', '2026-07-01 10:00:00'),
  row('item', 'Undated Gem', '')
])
/** Another character saw the old ring again inside the window, and an older sword. */
const ALT = snap([row('item', 'Old Ring', '2026-12-01 10:00:00'), row('item', 'Old Sword', '2026-06-15 10:00:00')])

test('the rows Days back alone keeps off, once each, never one the list still shows', () => {
  const kept = gapsSince(LIVE, CUT.stamp).rows
  const older = outsideWindow([LIVE], kept, CUT.stamp)
  assert.deepEqual(older.map((r) => r.name).sort(), ['Kamas', 'Old Ring', 'a kobold'])
  // Under All characters the alt's newer sighting keeps Old Ring on the list.
  const joinedKept = [...kept, row('item', 'Old Ring', '2026-12-01 10:00:00')]
  const joined = outsideWindow([LIVE, ALT], joinedKept, CUT.stamp)
  assert.deepEqual(joined.map((r) => r.name).sort(), ['Kamas', 'Old Sword', 'a kobold'])
  assert.deepEqual(outsideWindow([LIVE, LIVE], kept, CUT.stamp).length, 3, 'a row two sources hold is counted once')
})

test('the count follows the view on screen: domain, search, zone and the marked players', () => {
  const older = outsideWindow([LIVE], gapsSince(LIVE, CUT.stamp).rows, CUT.stamp)
  const view = { domain: 'mob' as const, query: '', zone: null }
  assert.equal(daysHiddenRows(older, playerNames([], []), view).length, 2)
  assert.equal(daysHiddenRows(older, playerNames(['kamas'], []), view).length, 1, 'a marked player is hidden by its mark, not the window')
  assert.equal(daysHiddenRows(older, playerNames([], []), { ...view, query: 'kob' }).length, 1)
  assert.equal(daysHiddenRows(older, playerNames([], []), { ...view, domain: 'item' }).length, 1)
})

test('Show sets Days back just far enough, and that window brings every counted row back', () => {
  const older = outsideWindow([LIVE], gapsSince(LIVE, CUT.stamp).rows, CUT.stamp)
  const days = daysToShow(older, TODAY)
  assert.equal(days, 168, 'from 2026-07-01 to 2026-12-16')
  const wider = gapsSince(LIVE, cutoffOf(days, new Date(2026, 11, 16)).stamp)
  assert.equal(wider.rows.length, LIVE.rows.length, 'every row is back')
  assert.equal(outsideWindow([LIVE], wider.rows, cutoffOf(days, new Date(2026, 11, 16)).stamp).length, 0)
  assert.equal(daysToShow([], TODAY), 1)
  assert.equal(daysToShow([row('item', 'Ancient', '1990-01-01 00:00:00')], TODAY), 3650, 'clamped to the field\'s top')
})
