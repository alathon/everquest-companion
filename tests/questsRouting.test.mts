// The Quests tab's Maps doors park their way back (the tester, 2026-12-02: "Open in Maps" and the
// Start card's "Map" left the tab and the OS back command stayed on Maps). Since 2026-12-04 every
// tab's zone link is anchored: there is one zone opener (tests/zoneLinkOpener.test.mts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p: string): string => readFileSync(new URL('../' + p, import.meta.url), 'utf8')

test('the Quests tab opens Maps through the anchored zone opener', () => {
  const tab = read('src/renderer/src/features/quests/QuestsTab.tsx')
  assert.match(tab, /onOpenMapZone=\{routing\.openMapZone\}/)
  const routing = read('src/renderer/src/appRouting.ts')
  const body = routing.slice(routing.indexOf('const openMapZone'), routing.indexOf('const openMapAt'))
  assert.match(body, /linkTo\('maps', true\)/)
})

test('the side panel takes focus on open and gives it back on close', () => {
  const panel = read('src/renderer/src/features/quests/QuestSidePanel.tsx')
  assert.match(panel, /useDialogFocus\(paper\)/)
  // the paper is the shared dock panel's (lib/DockPanel.tsx), which hangs the ref on its dialog paper
  assert.match(panel, /paperRef=\{paper\}/)
  assert.match(read('src/renderer/src/lib/DockPanel.tsx'), /ref=\{paperRef\}/)
  assert.match(panel, /before\.focus\(\)/)
})

test('the plan page titles its section "The plan" and carries the one-line footer', () => {
  const page = read('src/renderer/src/features/quests/QuestPlanPage.tsx')
  assert.match(page, /PLAN_TITLE = 'The plan'/)
  assert.match(page, /title=\{PLAN_TITLE\}/)
  assert.match(page, /data-testid="quest-plan-foot"/)
})
