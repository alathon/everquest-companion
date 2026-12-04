// questSortSteps.mts — the Quests list's sortable headers and its reward line, as wiring (owner,
// 2026-12-03: "all tabular grids need columns to be sortable always"; the Monk Epic Quest's Celestial
// Fists cut from its row). The order rules are unit-tested (tests/questsBrowseSort.test.mts).
import type { Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'

const ROW = '[data-testid="quests-row"]'
const LEVEL = '[data-testid="quests-sort-level"]'
const EPIC = '[data-testid="quests-chip-epic"]'

const pages = (page: Page): Promise<string> => page.evaluate((s) => [...document.querySelectorAll(s)].map((r) => r.getAttribute('data-page')).join('|'), ROW)
const levels = (page: Page): Promise<number[]> =>
  page.evaluate((s) => [...document.querySelectorAll(`${s} [data-testid="quests-row-level"]`)].map((e) => Number(e.textContent)).filter((n) => Number.isFinite(n)), ROW)

const ordered = (xs: number[], up: boolean): boolean => xs.every((x, i) => i === 0 || (up ? xs[i - 1] <= x : xs[i - 1] >= x))

/** Level opens low to high, flips, and the third click puts the list back in its own order. */
export async function stepLevelSort(page: Page): Promise<void> {
  const before = await pages(page)
  await page.click(LEVEL)
  const up = await settle(() => pages(page), (p) => p !== before, { timeoutMs: 10_000 })
  const upLevels = await levels(page)
  check('a click on the Quests list\'s Level header reorders the list, low levels first', up !== before && upLevels.length > 1 && ordered(upLevels, true), upLevels.slice(0, 8).join(','))
  await page.click(LEVEL)
  const down = await settle(() => pages(page), (p) => p !== up, { timeoutMs: 10_000 })
  const downLevels = await levels(page)
  check('a second click flips it, high levels first', down !== up && ordered(downLevels, false), downLevels.slice(0, 8).join(','))
  await page.click(LEVEL)
  const back = await settle(() => pages(page), (p) => p === before, { timeoutMs: 10_000 })
  check('a third click returns the list to its own order', back === before)
}

/** Under the Epic chip, with no search, the Monk Epic Quest's row names Celestial Fists, its last reward. */
export async function stepFinalReward(page: Page): Promise<void> {
  const count = (): Promise<string> => page.evaluate(() => document.querySelector('[data-testid="quests-count"]')?.textContent ?? '')
  const before = await count()
  await page.click(EPIC)
  const text = await settle(
    () => page.evaluate((s) => document.querySelector(`${s}[data-page="Monk Epic Quest"] [data-testid="quests-row-rewards"]`)?.textContent ?? null, ROW),
    (t) => t !== null,
    { timeoutMs: 15_000 }
  )
  check('the Monk Epic Quest row names its final reward, Celestial Fists, without a search', (text ?? '').includes('Celestial Fists'), String(text))
  await page.click(EPIC)
  // the list follows the chip a render later: wait for it to be back before the next step counts
  await settle(count, (t) => t === before, { timeoutMs: 15_000 })
}
