// A step of tests/e2e/quests.e2e.mts (owner, 2026-12-05): a name the page MISSPELLS shows our record's name on
// the node while the node keeps its key (Scouts Cape Quest: the page writes "Scout Cape", the item is "Scouts
// Cape"; the node is still `i:scout cape`, so a tick saved on it stays), and a SCROLL written where an item
// goes ("Spell: True North", Sentry Xyrin Quest) carries the app's spell card (lib/SpellName) and opens it.
// WIRING ONLY: which names are misspelt and that no id, key or tick moves is tests/questPackSpelling.test.mts.

import type { Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'
import { nodeSel, openQuest, shoot } from './questsSteps.mjs'

const SCOUT_KEY = 'i:scout cape'
const SPELL = '[data-testid="quest-item-spell"][data-spell="True North"]'

export async function stepShownName(page: Page): Promise<void> {
  if (!check('Scouts Cape Quest opens', await openQuest(page, 'Scouts Cape Quest'))) return
  const text = await settle(() => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', nodeSel(SCOUT_KEY)), (t) => t !== '', { timeoutMs: 15_000 })
  check('the misspelt item\'s node keeps its key and shows our record\'s name', text.includes('Scouts Cape') && !text.includes('Scout Cape'), text)
  await page.mouse.move(0, 0)
  await shoot(page, 'shown-name-node', '[data-testid="quest-steps"]')
}

export async function stepScrollSpell(page: Page): Promise<void> {
  if (!check('Sentry Xyrin Quest opens', await openQuest(page, 'Sentry Xyrin Quest'))) return
  const there = await page.waitForSelector(SPELL, { timeout: 15_000 }).then(() => true).catch(() => false)
  if (!check('"Spell: True North" is drawn as the spell True North', there)) return
  await page.hover(SPELL)
  const card = await settle(() => page.evaluate(() => document.querySelector('[role="tooltip"]')?.textContent ?? ''), (t) => t.includes('True North'), { timeoutMs: 10_000 })
  check('hovering it opens the spell card', card.includes('True North'), card.slice(0, 80))
  await shoot(page, 'scroll-spell-card')
  await page.mouse.move(0, 0)
}
