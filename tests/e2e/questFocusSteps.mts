// A step of tests/e2e/quests.e2e.mts (owner, 2026-12-03, on The Fiery Avenger's "Blessing of Nobility / Give
// to Inte Akera" panel: "i need also a quick way to know what's the INPUT and OUTPUT here. TURN IN and
// REWARD"): on the committed data the panel's FIRST block is the focus block, reading Turn in -> Reward,
// the input naming the item (SoulFire, from Zimel's Blades), the Done switch inside it; "Before that" sits
// below, folded, and its fold is remembered. WIRING ONLY: the words per step kind are tests/questsFocus.

import type { Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'
import { nodeSel, openQuest, shoot } from './questsSteps.mjs'

const FIERY = 'The Fiery Avenger'
const NOBILITY = 'i:blessing of nobility'
const PREFS = 'eq.quests.viewPrefs'

const textOf = (page: Page, sel: string): Promise<string> => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel)

export async function stepFocusBlock(page: Page): Promise<void> {
  if (!check('The Fiery Avenger opens', await openQuest(page, FIERY))) return
  await page.waitForSelector(nodeSel(NOBILITY), { timeout: 15_000 }).catch(() => undefined)
  await page.click(nodeSel(NOBILITY))
  await page.waitForSelector('[data-testid="quest-node-panel"]', { timeout: 10_000 })
  const first = await page.evaluate(() => document.querySelector('[data-testid="quest-node-panel"]')?.firstElementChild?.getAttribute('data-testid') ?? '')
  check("the step panel's first block is the focus block", first === 'quest-focus', first)
  const inVerb = await textOf(page, '[data-testid="quest-focus-in-verb"]')
  const outVerb = await textOf(page, '[data-testid="quest-focus-out-verb"]')
  const input = await textOf(page, '[data-testid="quest-focus-input"]')
  const out = await textOf(page, '[data-testid="quest-focus-out"]')
  check('the focus block reads Turn in -> Reward for a give step', inVerb.startsWith('Turn in') && outVerb.includes('Reward'), `${inVerb} | ${outVerb}`)
  check("the input names the item the sub-quest gives, with where it comes from", input.includes('SoulFire') && input.includes("from: Zimel's Blades") && !input.includes('Quest:'), input)
  check('the reward names what the step gives', out.includes('Blessing of Nobility'), out)
  const done = await page.evaluate(() => document.querySelector('[data-testid="quest-focus"] input[data-testid="quest-node-done"]') !== null)
  check('the Done switch sits in the focus block', done)
  const status = await textOf(page, '[data-testid="quest-focus-status"]')
  check('the focus block carries one status line', status !== '', status)
  await shoot(page, 'focus-block', '[data-testid="quest-node-panel"]')
  // "Before that": below, folded by default; a click opens it and the choice is kept for every step
  const folded = await page.getAttribute('[data-testid="quest-node-before"]', 'data-open')
  check('"Before that" is folded by default', folded === 'false', String(folded))
  await page.click('[data-testid="quest-node-before-toggle"]')
  const opened = await settle(() => page.getAttribute('[data-testid="quest-node-before"]', 'data-open'), (o) => o === 'true', { timeoutMs: 5_000 })
  const kept = await page.evaluate((k) => localStorage.getItem(k) ?? '', PREFS)
  check('opening "Before that" is remembered', opened === 'true' && kept.includes('"stepBefore":true'), `${String(opened)} ${kept}`)
  await page.click('[data-testid="quest-node-before-toggle"]')
  await settle(() => page.getAttribute('[data-testid="quest-node-before"]', 'data-open'), (o) => o === 'false', { timeoutMs: 5_000 })
  await stepRaiseFold(page)
  await page.keyboard.press('Escape')
}

/** "How to raise" on the gated step (owner, 2026-12-04: "maybe a drop down ... we don't want to overwhelm them"):
 *  folded by default; opened, it lists kills from the mob catalog and links the Factions tab. The order and
 *  the words are tests/questFactionRaise. */
async function stepRaiseFold(page: Page): Promise<void> {
  const fold = '[data-testid="quest-raise"][data-faction="Deepwater Knights"]'
  const folded = await page.getAttribute(fold, 'data-open').catch(() => null)
  check('the gated step has a folded "How to raise Deepwater Knights"', folded === 'false', String(folded))
  if (folded !== 'false') return
  await page.click(`${fold} [data-testid="quest-raise-toggle"]`)
  const rows = await settle(() => page.evaluate(() => document.querySelectorAll('[data-testid="quest-raise-row"]').length), (n) => n > 0, { timeoutMs: 10_000 })
  const more = await textOf(page, '[data-testid="quest-raise-more"]')
  check('opened, it lists a few kills that raise it and links the Factions tab', rows > 0 && rows <= 5 && more.includes('Factions tab'), `${String(rows)} | ${more}`)
  await shoot(page, 'focus-raise', '[data-testid="quest-node-panel"]')
  await page.click(`${fold} [data-testid="quest-raise-toggle"]`)
  await settle(() => page.getAttribute(fold, 'data-open'), (o) => o === 'false', { timeoutMs: 5_000 })
}
