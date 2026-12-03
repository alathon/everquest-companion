// A step of tests/e2e/quests.e2e.mts: the item card on next-in-chain names (owner, relayed 2026-12-02,
// of "SoulFire is used by: ... The Fiery Avenger ✓ In plan · The Torrid Corruptor ✓ In plan": "Hovering
// over these should maybe show the item?"). With SoulFire planned alone: hovering The Torrid Corruptor's
// name in its "Next: uses this reward" box opens its reward's item card; in the List view's "SoulFire is
// used by" line the quest's name does the same and "SoulFire" opens its own card.

import type { Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'
import { NODE, shoot } from './questsSteps.mjs'

const TORRID = 'The Torrid Corruptor'
const CARD = '.MuiTooltip-popper [data-testid="item-card"]'
const cardText = (page: Page): Promise<string | null> => page.evaluate((c) => document.querySelector(c)?.textContent ?? null, CARD)

/** Hover `sel`; the item card's text once it opens (it waits 250 ms), or null. */
async function hoverCardText(page: Page, sel: string): Promise<string | null> {
  await page.mouse.move(0, 0)
  await settle(() => cardText(page), (t) => t === null, { timeoutMs: 3_000 })
  await page.hover(sel)
  return settle(() => cardText(page), (t) => t !== null && t !== '', { timeoutMs: 5_000 })
}

async function itemOf(page: Page, sel: string): Promise<string> {
  return (await page.getAttribute(sel, 'data-item')) ?? ''
}

export async function stepNextHover(page: Page): Promise<void> {
  if ((await page.$('[data-testid="quest-plan"]')) === null) await page.click('[data-testid="quests-nav-plan"]')
  await settle(() => page.evaluate((s) => document.querySelectorAll(s).length, NODE), (n) => n > 0, { timeoutMs: 15_000 })
  const boxName = `[data-testid="quest-used-by"][data-page="${TORRID}"] [data-testid="quest-used-by-open"]`
  if (!check('the Plan page offers The Torrid Corruptor after SoulFire (for the hover)', (await page.waitForSelector(boxName, { timeout: 15_000 }).catch(() => null)) !== null)) return
  const reward = await itemOf(page, boxName)
  const inBox = await hoverCardText(page, boxName)
  check("hovering a next quest's name in its box opens its reward's item card", reward !== '' && (inBox ?? '').includes(reward), `reward "${reward}", card "${(inBox ?? '').slice(0, 60)}"`)
  await shoot(page, 'next-box-reward-card', '[data-testid="quests-view"]')
  await page.mouse.move(0, 0)
  await page.click('[data-testid="quest-mode-list"]')
  const listName = `[data-testid="quest-next-item"][data-page="${TORRID}"] [data-testid="quest-next-name"]`
  await page.waitForSelector(listName, { timeout: 10_000 })
  const inList = await hoverCardText(page, listName)
  check('…and its name in the "is used by" line does the same', (inList ?? '').includes(reward), (inList ?? '').slice(0, 60))
  const own = '[data-testid="quest-next-reward"]'
  const ownItem = await itemOf(page, own)
  const ownCard = await hoverCardText(page, own)
  check('the reward named before "is used by" opens its own item card', ownItem !== '' && (ownCard ?? '').includes(ownItem), `"${ownItem}": "${(ownCard ?? '').slice(0, 60)}"`)
  await shoot(page, 'next-list-reward-card', '[data-testid="quests-view"]')
  await page.mouse.move(0, 0)
  await page.click('[data-testid="quest-mode-graph"]')
  await page.waitForSelector(NODE, { timeout: 10_000 })
  // leave the Plan page: the relaunch check reads the Plan door, which the Plan page itself has not
  if (await page.$('[data-testid="quests-to-list"]')) await page.click('[data-testid="quests-to-list"]')
}
