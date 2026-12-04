// A step of tests/e2e/quests.e2e.mts for the owner's ask of 2026-12-03: "all locations in the app should be
// copiable /way commands". On the quest page the Start card's giver loc is a click (components/CopyLoc.tsx)
// that copies its /waypoint and says so with the Maps tab's own notice; the words of the line and its source
// are unit-tested (tests/questWay.test.mts).

import type { ElectronApplication, Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'
import { mainClipboard } from './questOverlayWaySteps.mjs'

const LOC = '[data-testid="quests-start-loc"]'
const NOTICE = '[data-testid="maps-waypoint-copied"]'

/** The machine's real clipboard: the user's text is read first and put back (copy.e2e.mts's rule). */
export async function stepStartLocCopy(app: ElectronApplication, page: Page): Promise<void> {
  const loc = await page.$(LOC)
  if (!check("the Start card's giver loc is a click that copies its /waypoint", loc !== null)) return
  const hint = await page.$eval(LOC, (e) => e.getAttribute('title')).catch(() => null)
  check('…with the hover hint "Copy /waypoint"', hint === 'Copy /waypoint', String(hint))
  const user = await mainClipboard(app)
  await page.click(LOC)
  const said = await settle(() => page.$eval(NOTICE, (e) => e.textContent ?? '').catch(() => ''), (t) => t !== '', { timeoutMs: 10_000 })
  if (user !== '') await mainClipboard(app, user)
  check('…and the click says it copied the line, in the Maps tab\'s words', /^Copied \/waypoint -?\d+, -?\d+(, -?\d+)? \(/.test(said), said)
  // the notice closes itself; nothing below depends on it
}
