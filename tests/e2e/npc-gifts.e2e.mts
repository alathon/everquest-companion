/**
 * Headless Electron spec for ITEMS AN NPC HANDS OVER FOR A KEYWORD (owner, 2026-12-04: "i just talked
 * to an NPC and said specific names and got books but the app doesn't know that"; "you can get the rest
 * from my log and my SAY messages").
 *
 * WIRING ONLY. Which say each book pairs with, the lead-in and the page's dropsfrom text are pinned in
 * tests/gapNpcGifts.test.mts over the same lines. This proves what only the real app can: the engine's
 * NPC visits and its item rows, read from Librarian Kesler's lines appended live, reach the Gaps tab's
 * details as the giver, and its one-click Remove round-trips through the edits store.
 *
 * Run: `npm run test:e2e -- npc-gifts` (or node --import tsx this file).
 */
import type { Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle, waitHydrated } from './appHarness.mjs'
import { mainWindow } from './appWindow.mjs'
import { launchOnFixture, stageFixture } from './logFixture.mjs'
import { KESLER_LINES, unstamped } from '../npcGiftLines.mjs'

const GIFT = '[data-testid="gaps-npc-gift"]'
const textOf = (p: Page, sel: string): Promise<string> => p.$eval(sel, (el) => el.textContent ?? '').catch(() => '')

async function openBook(page: Page): Promise<boolean> {
  await page.click('[data-testid="nav-gaps"]', { timeout: 15_000 })
  await page.fill('[data-testid="gaps-search"]', 'Underfoot Musings')
  const rows = await settle(() => countOf(page, '[data-testid="gaps-row"]'), (n) => n === 1, { timeoutMs: 60_000 })
  if (!check('the book the log only saw in an offer is an Items row', rows === 1, `${String(rows)} rows`)) return false
  await page.click('[data-testid="gaps-row"]')
  return true
}

async function stepGiver(page: Page): Promise<void> {
  const line = await settle(() => textOf(page, GIFT), (t) => t.includes('Librarian Kesler'), { timeoutMs: 30_000 })
  check('engine data reaches the details: the giver, its zone and the says that got it', line.includes('Given by Librarian Kesler in Paineel when you said "care for any books", then "the underfoot"'), line)
  check('…marked as read from the log', line.includes('From your log, check before saving.'), line)
  await page.click('[data-testid="gaps-npc-gift-remove"]')
  const left = await settle(() => countOf(page, '[data-testid="gaps-npc-gift-restore"]'), (n) => n === 1, { timeoutMs: 10_000 })
  check('one click leaves it out of the page', left === 1 && (await textOf(page, GIFT)).includes('Left out of the page.'))
  await page.click('[data-testid="gaps-npc-gift-restore"]')
  const back = await settle(() => countOf(page, '[data-testid="gaps-npc-gift-remove"]'), (n) => n === 1, { timeoutMs: 10_000 })
  check('Put back returns it', back === 1)
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-toast.log')
  const { app, close } = await launchOnFixture(log)
  const page = await mainWindow(app)
  const consoleErrors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text())
  })
  try {
    await waitHydrated(page)
    const wrote = log.append(...unstamped(KESLER_LINES))
    check('the append driver wrote the conversation and the offers', wrote === KESLER_LINES.length)
    if (await openBook(page)) await stepGiver(page)
    check('no renderer console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    if (failures.length > 0) await dumpArtifacts(page, 'npc-gifts')
    await close()
    await log.dispose()
  }
  reportRun()
}

void main()
