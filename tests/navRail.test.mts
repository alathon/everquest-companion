// navRail.test.mts - the left menu's beta marks (owner, 2026-12-02: "mark quests and the new
// collections tabs with the (beta) next to them on the side panel"; src/shared/navRail.ts). The
// naming rules, then source pins for the wiring a unit test cannot draw. The rendered marks are
// tests/e2e/nav-rail.e2e.mts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BETA_WORD, navRowName, navRowTip } from '../src/shared/navRail'

const src = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8')
const NAV = src('../src/renderer/src/components/NavDrawer.tsx')
const VIEWS = src('../src/renderer/src/appViews.ts')

/** The views `BETA_VIEWS` lists, read out of the source (appViews.ts is renderer code). */
function betaViews(): string[] {
  const m = /export const BETA_VIEWS: readonly View\[\] = \[([^\]]*)\]/.exec(VIEWS)
  assert.ok(m, 'BETA_VIEWS is one array literal')
  return [...(m[1] ?? '').matchAll(/'(\w+)'/g)].map((x) => x[1] ?? '')
}

test('a beta row is named "Quests, beta" and reads "Quests (beta)"; any other row is its name', () => {
  assert.equal(BETA_WORD, 'beta')
  assert.equal(navRowName('Quests', true), 'Quests, beta')
  assert.equal(navRowTip('Collections', true), 'Collections (beta)')
  assert.equal(navRowName('Maps', false), 'Maps')
  assert.equal(navRowTip('Maps', false), 'Maps')
})

test('Quests and Collections are the beta tabs; Gear and Spells stay unmarked (owner, 2026-11-28)', () => {
  assert.deepEqual(betaViews(), ['quests', 'collections'])
  // "everything's beta lol": the 2026-11-28 removal still holds for the two it named.
  assert.ok(!betaViews().includes('gear') && !betaViews().includes('spells'))
})

test('the mark is data: the row reads BETA_VIEWS, and the tab names stay plain', () => {
  assert.match(NAV, /const beta = isBetaView\(row\.view\)/)
  assert.match(NAV, /aria-label=\{navRowName\(label, beta\)\}/)
  assert.doesNotMatch(NAV, />\s*\(beta\)\s*<|'Quests \(beta\)'|'Collections \(beta\)'/, 'no hand-written mark in the drawer')
  // VIEW_LABELS is also every drill's "Back to ..." and the other lists that name a tab.
  assert.match(VIEWS, /^\s*quests: 'Quests',$/m)
  assert.match(VIEWS, /^\s*collections: 'Collections',$/m)
})

test('the mark is quiet and gives way before the name does', () => {
  const sx = src('../src/renderer/src/components/navSx.ts')
  const name = sx.slice(sx.indexOf('BETA_NAME_SX'), sx.indexOf('BETA_MARK_SX'))
  assert.match(name, /whiteSpace: 'nowrap', flexShrink: 0/)
  const mark = sx.slice(sx.indexOf('export const BETA_MARK_SX'), sx.indexOf('NAV_GROUP_INDENT'))
  assert.match(mark, /fontSize: '0\.75em'/)
  assert.match(mark, /color: 'text\.disabled'/)
  assert.match(mark, /flexShrink: 1/)
})
