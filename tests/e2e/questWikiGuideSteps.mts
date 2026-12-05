// A step of tests/e2e/quests.e2e.mts (owner, 2026-12-05: "please add in a button or tab or section a user can
// see the wiki guide"; Malkil: "as long as it's attributed"): on a quest page the "Wiki guide" chip beside
// Graph / List shows the page's own text from the committed cache under its credit line (page, revision,
// contributors, licence deed), the step-only chips step aside, a catalog quest named in the text opens that
// quest, Back returns to the guide, and Graph brings the steps back. WIRING ONLY: the converter is
// tests/wikiText.test.mts, the shipped chunks tests/questGuide.test.mts.
//
// No named inner functions in a page.evaluate: the test bundler wraps them in __name (BRANCH_NOTES, Quests
// tab traps).

import type { Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'
import { openQuest, shoot } from './questsSteps.mjs'

const FIERY = 'The Fiery Avenger'
const ZIMEL = "Zimel's Blades (SoulFire)"

const pageOpen = (page: Page): Promise<string | null> => page.evaluate(() => document.querySelector('[data-testid="quests-page"]')?.getAttribute('data-page') ?? null)

/** The text, its credit line and the chips while the guide shows. */
async function checkGuideShown(page: Page): Promise<void> {
  const seen = await page.evaluate(() => {
    const text = document.querySelector('[data-testid="quest-wiki-text"]')?.textContent ?? ''
    return {
      walkthrough: [...document.querySelectorAll('[data-testid="quest-wiki-text"] h3')].some((h) => h.textContent === 'Walkthrough'),
      raw: ['{{', '}}', '[[File:', 'questTopTable'].some((m) => text.includes(m)),
      credit: document.querySelector('[data-testid="quest-wiki-credit"]')?.textContent ?? '',
      zones: document.querySelector('[data-testid="quest-zones"]') !== null,
      pressed: document.querySelector('[data-testid="quest-mode-guide"]')?.getAttribute('aria-pressed')
    }
  })
  const [pageHref = '', rev = '', history = '', licence = ''] = await page.evaluate(() =>
    ['page', 'rev', 'history', 'licence'].map((k) => document.querySelector(`[data-testid="quest-wiki-credit-${k}"]`)?.getAttribute('href') ?? '')
  )
  check('the guide has the Walkthrough heading and no raw wikitext', seen.walkthrough && !seen.raw, JSON.stringify({ w: seen.walkthrough, raw: seen.raw }))
  check(
    'the credit links the page, its revision, its contributors and the licence deed',
    pageHref === 'https://eqlwiki.com/The_Fiery_Avenger' && rev.startsWith('https://eqlwiki.com/index.php?oldid=') && history.endsWith('title=The_Fiery_Avenger&action=history') && licence === 'https://creativecommons.org/licenses/by-sa/4.0/',
    JSON.stringify({ pageHref, rev, history, licence })
  )
  check('the credit says where the text is from and that it was converted', seen.credit.includes('EverQuest Legends Wiki') && seen.credit.includes('eqlwiki contributors') && seen.credit.includes('Converted from wikitext'), seen.credit)
  check('Group by zone steps aside while the guide shows; the chip reads pressed', !seen.zones && seen.pressed === 'true', JSON.stringify({ zones: seen.zones, pressed: seen.pressed }))
}

/** A catalog quest named in the text opens that quest; Back returns to this one, still on its guide. */
async function checkGuideLinks(page: Page): Promise<void> {
  const link = page.locator('[data-testid="quest-wiki-text"] [role="button"]', { hasText: ZIMEL }).first()
  if (!check("the text names Zimel's Blades (SoulFire) as an in-app quest link", (await link.count()) > 0)) return
  await link.click()
  const opened = await settle(() => pageOpen(page), (p) => p === ZIMEL, { timeoutMs: 10_000 })
  check('the link opens that quest page', opened === ZIMEL, String(opened))
  await page.click('[data-testid="quests-hist-back"]')
  const back = await settle(() => pageOpen(page), (p) => p === FIERY, { timeoutMs: 10_000 })
  const still = await page.waitForSelector('[data-testid="quest-wiki-text"]', { timeout: 10_000 }).then(() => true).catch(() => false)
  check('Back returns to The Fiery Avenger on its guide', back === FIERY && still, String(back))
}

export async function stepWikiGuide(page: Page): Promise<void> {
  if (!check('The Fiery Avenger opens for its wiki guide', await openQuest(page, FIERY))) return
  await page.click('[data-testid="quest-mode-guide"]')
  const shown = await page.waitForSelector('[data-testid="quest-wiki-text"]', { timeout: 15_000 }).then(() => true).catch(() => false)
  if (!check('the Wiki guide chip shows the page text', shown)) return
  await checkGuideShown(page)
  await shoot(page, 'quest-wiki-guide', '[data-testid="quest-wiki-guide"]')
  await checkGuideLinks(page)
  await page.click('[data-testid="quest-mode-graph"]')
  const graph = await page.waitForSelector('[data-testid="quest-node"]', { timeout: 10_000 }).then(() => true).catch(() => false)
  const gone = (await page.$('[data-testid="quest-wiki-guide"]')) === null
  check('Graph brings the steps back and the guide leaves', graph && gone)
}
