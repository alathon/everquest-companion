// ONE PLAYER'S PETS IN ONE BAR, "<Owner>'s Pets" (owner, 2026-12-02; requirements/meter-pet-split.md),
// walked through Preferences and the Combat tab.
//
// It runs after the pet steps because only they leave a live fight with TWO pets of yours in it:
// Vebarn, bound by `/pet attack`, and Gonekn, who named you its leader and retired Vebarn (the
// engine's one-summoned-pet rule keeps a retired pet's earlier damage on its own row; from Rulers of
// Kunark's launch day the harness's lines carry a Kunark date and both stay yours, engine
// combat/petcap.rs). Two rows of kind `pet` is exactly what the switch gathers, either way.
//
// WIRING ONLY (BRANCH_NOTES "Test hygiene: what e2e checks"): the switch reaches the store, the
// example and the meter, and the gathered bar drills into its pets. Which pets gather, the name, the
// sums and every layout's reading are tests/combatPetPacks.test.mts.
//
// Pictures: with EQ_E2E_SHOT_DIR set, the preference with its example and the gathered meter are
// saved there (spellSetsSteps.shoot); without it nothing is captured.

import type { ElectronApplication, Page } from 'playwright-core'
import { check, note, settle, snapshot } from './appHarness.mjs'
import { drilled, meterRows } from './drill.mjs'
import { setPetLayout } from './combatPrefsSteps.mjs'
import { shoot } from './spellSetsSteps.mjs'

const KEY = 'eq.combat.petsTogether'
const TOGGLE = '[data-testid="pref-pets-together"]'
const PREVIEW = '[data-testid="pref-pet-layout-preview"]'
const ROW = '[data-testid="meter-row"]'
/** "Show my character name instead of You" is off in this spec, so your pets' bar reads exactly
 *  this; with it on it would be "Primitive's Pets" (owner, relayed 2026-12-03; the name rule is
 *  useCombatPrefs.usePetPack, the label combatPetPacks.petsLabel). */
const PACK = 'Your Pets'

async function picture(app: ElectronApplication, page: Page, name: string): Promise<void> {
  if (process.env.EQ_E2E_SHOT_DIR) await shoot(app, page, name)
}

/** Every meter row's text, whitespace-collapsed. */
function rowTexts(page: Page, within = ''): Promise<string[]> {
  return page.$$eval(`${within}${ROW}`, (rows) => rows.map((r) => ((r as HTMLElement).innerText ?? '').replace(/\s+/g, ' ').trim()))
}

/** Flip the switch from Preferences > Combat (clicking it, as a user does) and read the store. */
async function setPetsTogether(page: Page, on: boolean): Promise<boolean> {
  await page.click('[data-testid="nav-preferences"]', { timeout: 30_000 })
  await page.waitForSelector('[data-testid="prefs-rail-combat"]', { timeout: 20_000 })
  await page.click('[data-testid="prefs-rail-combat"]')
  await page.waitForSelector(TOGGLE, { timeout: 20_000 })
  const want = on ? '1' : '0'
  const now = await page.evaluate((k) => localStorage.getItem(k), KEY)
  if ((now === '1') !== on) await page.click(`${TOGGLE} input`, { timeout: 15_000 })
  const got = await settle(() => page.evaluate((k) => localStorage.getItem(k), KEY), (v) => v === want || (!on && v === null), { timeoutMs: 8_000 })
  return got === want || (!on && got === null)
}

export async function stepPetsTogether(app: ElectronApplication, page: Page): Promise<void> {
  await meterRows(page)
  const pets = (await snapshot(page)).selected?.entities.filter((e) => e.kind === 'pet') ?? []
  if (pets.length < 2) {
    note(`the selected fight has ${String(pets.length)} pet row(s) of yours; the gathered bar is not asserted`)
    return
  }
  if (!check('the pet layout can be set to Its own bar', await setPetLayout(page, 'separate', 'nav-combat'))) return
  if (!check('the pets-together switch turns on and is stored', await setPetsTogether(page, true))) return
  // The example's two pets become one bar: Kyle, You, Your Pets.
  const example = await settle(() => rowTexts(page, `${PREVIEW} `), (t) => t.length === 3, { timeoutMs: 8_000 })
  check('the example draws the two pets as one bar', example.length === 3 && example.some((t) => t.includes(PACK)), example.join(' | '))
  await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: 'center' }), TOGGLE)
  await picture(app, page, 'pets-together-preference')

  await page.click('[data-testid="nav-combat"]', { timeout: 30_000 })
  await page.waitForSelector('[data-testid="combat-dashboard"]', { timeout: 30_000 })
  const rows = await settle(() => rowTexts(page), (t) => t.some((r) => r.includes(PACK)), { timeoutMs: 15_000 })
  check(`your two pets are one bar, "${PACK}"`, rows.some((r) => r.includes(PACK)), rows.join(' | '))
  // (A retired pet's later swing is nobody's, so a row may name it as `Pet (X) - owner unknown`.)
  const own = rows.filter((r) => pets.some((p) => r.includes(p.name) && !r.includes('owner unknown')))
  check('…and neither pet has a bar of its own', own.length === 0, rows.join(' | '))
  await picture(app, page, 'pets-together-meter')

  const at = rows.findIndex((r) => r.includes(PACK))
  await page.locator(ROW).nth(at).click({ timeout: 15_000 })
  check('the bar drills into its pets', (await settle(() => drilled(page), (d) => d, { timeoutMs: 10_000 })) === true)
  const crumb = await page.textContent('[data-testid="drill-crumb"]').catch(() => '')
  check(`the drill is "${PACK}"`, (crumb ?? '').includes(PACK), crumb ?? '')
  const listed = await page.evaluate(() => document.querySelector('[data-testid="dash-panel"]')?.textContent ?? '')
  check('…and lists each pet', pets.every((p) => listed.includes(p.name)), pets.map((p) => p.name).join(', '))
  await picture(app, page, 'pets-together-drill')
  await meterRows(page)

  check('the pets-together switch turns back off', await setPetsTogether(page, false))
  check('the pet layout can be set back to Inside your bar', await setPetLayout(page, 'nested', 'nav-combat'))
  await page.waitForSelector('[data-testid="combat-dashboard"]', { timeout: 30_000 })
}
