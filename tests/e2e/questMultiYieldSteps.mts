// A step of tests/e2e/quests.e2e.mts, run from stepGateName while The Fiery Avenger is open (owner,
// 2026-12-03: "why is head and robe split, is that because i need to do it twice?"): on the committed data
// the one kill of Miragul is the node for Miragul's Robe AND Miragul's Head, no "Dropped / Miragul's Head"
// node is drawn, the kill's hover counts each item, and the final hand-in's panel lists the Head among what
// it hands over. WIRING ONLY: the rule is tests/questsMultiYield.test.mts.

import type { Page } from 'playwright-core'
import { check } from './appHarness.mjs'
import { NODE, nodeSel } from './questsSteps.mjs'

const KILL = "i:miragul's robe"
const FINAL = 'r:The Fiery Avenger'

export async function stepMultiYield(page: Page): Promise<void> {
  await page.waitForSelector(nodeSel(FINAL), { timeout: 15_000 }).catch(() => undefined)
  const keys = await page.evaluate((s) => [...document.querySelectorAll(s)].map((n) => n.getAttribute('data-key') ?? ''), NODE)
  check("The Fiery Avenger draws the Miragul kill and no separate Miragul's Head node", keys.includes(KILL) && !keys.includes("i:miragul's head"), keys.join(' | '))
  const title = (await page.getAttribute(nodeSel(KILL), 'title')) ?? ''
  check("the kill's hover counts each item it drops", title.includes("Gives: Miragul's Robe") && title.includes("Miragul's Head 0 / 1"), title)
  await page.click(nodeSel(FINAL))
  const items = await page
    .waitForSelector(`[data-testid="quest-node-panel"][data-key="${FINAL}"]`, { timeout: 10_000 })
    .then(() => page.evaluate(() => [...document.querySelectorAll('[data-testid="quest-node-panel"] [data-testid="quests-item"]')].map((n) => n.textContent ?? '')))
    .catch(() => [] as string[])
  check("the final hand-in's panel hands over both Miragul's Robe and Miragul's Head", items.some((t) => t.includes("Miragul's Robe")) && items.some((t) => t.includes("Miragul's Head")), items.join(' | '))
  await page.keyboard.press('Escape')
}
