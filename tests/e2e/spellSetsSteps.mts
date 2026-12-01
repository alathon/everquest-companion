/**
 * spellSetsSteps.mts — the Spells > Spell sets steps of spell-sets.e2e.mts (fork #13): the tab and
 * its two panes, the Suggested set's chips and boxes, and the Saved spell sets pane with its copies.
 * The editor's send, the restore and the overlay are in spellSetsWriteSteps.mts.
 *
 * WIRING ONLY (WORKFLOW.md, "What belongs in e2e"): which spells a suggestion picks, how a name
 * sorts, which slots a write uses are pinned by tests/spellSetSuggest.test.mts,
 * tests/spellSetsWrite.test.mts and tests/spellSetsEdit.test.mts. Here: the controls reach the
 * lists, the file in the game folder reaches the pane, and the pane's buttons reach main.
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { SPELL_SET_OVERLAY_RANKS_KEY } from '../../src/shared/spellSetOverlay'
import { ARTIFACTS, check, countOf, note, settle } from './appHarness.mjs'
import { FIXTURE_SETS } from './spellSetsFixture.mjs'

/** Where pictures go: EQ_E2E_SHOT_DIR when set, else this run's artifacts folder. */
const SHOT_DIR = process.env.EQ_E2E_SHOT_DIR ?? ARTIFACTS
export const shots: string[] = []

const NO_MOTION = '*,*::before,*::after{transition:none!important;animation:none!important}'

/**
 * A picture of a hidden window (WORKFLOW.md, "Screenshots of the hidden app"): transitions off,
 * invalidate and a thrown-away capture, then invalidate and the kept one, `stayHidden` so the
 * window never shows. Best effort: a failed capture is a note, never a check.
 */
export async function shoot(app: ElectronApplication, page: Page, name: string): Promise<void> {
  try {
    await page.addStyleTag({ content: NO_MOTION }).catch(() => undefined)
    const win = await app.browserWindow(page)
    const b64 = await win.evaluate(async (w) => {
      const b = w.getContentBounds()
      const rect = { x: 0, y: 0, width: b.width, height: b.height }
      w.webContents.invalidate()
      await new Promise((r) => setTimeout(r, 250))
      await w.webContents.capturePage(rect, { stayHidden: true }).catch(() => undefined)
      await new Promise((r) => setTimeout(r, 250))
      w.webContents.invalidate()
      await new Promise((r) => setTimeout(r, 250))
      return (await w.webContents.capturePage(rect, { stayHidden: true })).toPNG().toString('base64')
    })
    mkdirSync(SHOT_DIR, { recursive: true })
    const at = join(SHOT_DIR, `${name}.png`)
    writeFileSync(at, Buffer.from(b64, 'base64'))
    shots.push(at)
    console.log(`shot: ${at}`)
  } catch (err) {
    note(`screenshot ${name} failed: ${String(err)}`)
  }
}

/** Scroll an element to the top of its scroller, so a picture shows it. */
export async function reveal(page: Page, sel: string): Promise<void> {
  await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: 'start' }), sel).catch(() => undefined)
}

/** The names a list of rows carries in `data-spell` / `data-set`, in order. */
export function attrs(page: Page, sel: string, attr: string): Promise<string[]> {
  return page.$$eval(sel, (els, a) => els.map((e) => e.getAttribute(a) ?? ''), attr).catch(() => [])
}

const GEM = '[data-testid="spell-suggest-gem"]'

/** STEP 1: Spells > Spell sets mounts with its two panes, the suggested set above the reference. */
export async function stepLinesTab(app: ElectronApplication, page: Page): Promise<boolean> {
  await page.click('[data-testid="nav-spells"]')
  const tab = await settle(() => countOf(page, '[data-testid="tab-spellLines"]'), (n) => n === 1, { timeoutMs: 15_000 })
  check('1. the Spells area draws a Spell sets tab', tab === 1)
  if (tab !== 1) return false
  const word = await page.$eval('[data-testid="tab-spellLines"]', (el) => el.textContent ?? '').catch(() => '')
  check('1. …labelled "Spell sets" (owner, 2026-11-30)', word.trim() === 'Spell sets', word)
  await page.click('[data-testid="tab-spellLines"]')
  const view = await settle(() => countOf(page, '[data-testid="spell-lines-view"]'), (n) => n === 1, { timeoutMs: 15_000 })
  check('1. the Spell sets view mounts', view === 1)
  const panes = await page.$$eval('[data-testid="spell-lines-panes"] [role="tab"]', (els) => els.map((e) => e.textContent ?? '')).catch(() => [])
  check('1. …with the two panes "Suggested set" and "Saved spell sets"', panes.join('|') === 'Suggested set|Saved spell sets', panes.join('|'))
  // Level 50, typed: the log names none, and the suggested set is shared with Fill and the overlay.
  await page.fill('[data-testid="spell-lines-level"]', '50')
  const picks = await settle(() => countOf(page, '[data-testid="spell-lines-pick"]'), (n) => n > 0, { timeoutMs: 20_000 })
  check('1. the shipped spell lines reach the pane for the pinned class (Cleric 50)', picks > 0, `${String(picks)} rows`)
  // The suggested set first, the reference under its own heading below it (owner, 2026-11-30).
  const above = await page
    .evaluate(() => {
      const s = document.querySelector('[data-testid="spell-suggest"]')
      const h = document.querySelector('[data-testid="spell-lines-heading"]')
      return s !== null && h !== null && (s.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 ? (h.textContent ?? '') : ''
    })
    .catch(() => '')
  check('1. the suggested set sits above "Newest version of each spell line"', above === 'Newest version of each spell line', above)
  await shoot(app, page, '1-lines-tab')
  return picks > 0
}

/** Pick one Suggested set chip and wait for its list; the gem names, best first. */
async function suggested(page: Page, kind: 'buff' | 'heal' | 'damage'): Promise<string[]> {
  const on = await page.$eval(`[data-testid="spell-suggest-${kind}"]`, (el) => el.classList.contains('MuiChip-filled')).catch(() => false)
  if (!on) await page.click(`[data-testid="spell-suggest-${kind}"]`)
  await settle(() => attrs(page, '[data-testid="spell-suggest-list"]', 'data-kind'), (k) => k[0] === kind, { timeoutMs: 15_000 })
  return attrs(page, GEM, 'data-spell')
}

/** STEP 2a: the three chips each reach a list. Returns the Heals list (Fill puts the same in). */
async function stepChips(page: Page): Promise<string[]> {
  const chips = await countOf(page, '[data-testid^="spell-suggest-"][class*="MuiChip"]')
  check('2. the Suggested set has its Buffs / Heals / Combat chips', chips === 3, `${String(chips)} chips`)
  // The `damage` kind is the Combat set (owner, 2026-11-30): its id stays, its word is Combat.
  const word = await page.$eval('[data-testid="spell-suggest-damage"]', (el) => el.textContent ?? '').catch(() => '')
  check('2. the third chip reads Combat', word.trim() === 'Combat', word)
  const buffs = await suggested(page, 'buff')
  check('2. Buffs reaches a list of gems', buffs.length > 0, buffs.slice(0, 3).join(', '))
  const heals = await suggested(page, 'heal')
  check('2. Heals reaches a list of gems', heals.length > 0, heals.slice(0, 3).join(', '))
  return heals
}

/** STEP 2b: the Undead box changes Cleric 50's combat list, and is off again after. */
async function stepUndead(app: ElectronApplication, page: Page): Promise<void> {
  const plain = await suggested(page, 'damage')
  check('2. Combat reaches a list of gems', plain.length > 0, plain.join(', '))
  const box = '[data-testid="spell-suggest-undead"] input'
  check('2. the Undead box is there, off by default', (await page.isChecked(box).catch(() => true)) === false)
  await page.click(box)
  const undead = await settle(() => attrs(page, GEM, 'data-spell'), (g) => g.join('|') !== plain.join('|'), { timeoutMs: 10_000 })
  check('2. ticking Undead changes the Cleric 50 combat list', undead.join('|') !== plain.join('|'), `off: ${plain.join(', ')} | on: ${undead.join(', ')}`)
  await reveal(page, '[data-testid="spell-suggest"]')
  await shoot(app, page, '2-suggested-damage-undead')
  await page.click(box)
  const back = await settle(() => attrs(page, GEM, 'data-spell'), (g) => g.join('|') === plain.join('|'), { timeoutMs: 10_000 })
  check('2. …and unticking it puts the plain list back', back.join('|') === plain.join('|'))
}

/** STEP 2c: Show ranks sits beside Copy as text and writes the setting the overlay shares. */
async function stepShowRanks(page: Page): Promise<void> {
  const beside = await page
    .$eval('[data-testid="spell-suggest-show-ranks"]', (el) => el.parentElement?.querySelector('[data-testid="spell-suggest-copy"]') !== null)
    .catch(() => false)
  check('2. Show ranks sits beside Copy as text', beside)
  const box = '[data-testid="spell-suggest-show-ranks"] input'
  check('2. Show ranks is ticked by default', await page.isChecked(box).catch(() => false))
  // Not Copy as text itself: it would write the owner's clipboard.
  await page.click(box)
  const stored = await settle(
    () => page.evaluate((k) => localStorage.getItem(k), SPELL_SET_OVERLAY_RANKS_KEY),
    (v) => v === 'off',
    { timeoutMs: 5_000 }
  )
  check('2. unticking Show ranks stores the shared setting (off)', stored === 'off', String(stored))
}

/** STEP 2: the Suggested set. Returns the Heals names for the spell table Fill will read. */
export async function stepSuggested(app: ElectronApplication, page: Page): Promise<string[]> {
  const mounted = await settle(() => countOf(page, '[data-testid="spell-suggest"]'), (n) => n === 1, { timeoutMs: 15_000 })
  check('2. the Suggested set mounts', mounted === 1)
  if (mounted !== 1) return []
  const heals = await stepChips(page)
  await reveal(page, '[data-testid="spell-lines-view"]')
  await shoot(app, page, '2-suggested-heals-above-reference')
  await stepUndead(app, page)
  await stepShowRanks(page)
  return heals
}

/** STEP 3: the character file's sets listed, the Save Set line, Back up sets and its copies. */
export async function stepSavedSets(app: ElectronApplication, page: Page): Promise<boolean> {
  await page.click('[data-testid="spell-lines-pane-sets"]')
  const want = FIXTURE_SETS.map((s) => s.name)
  const listed = await settle(() => attrs(page, '[data-testid="spell-sets-set"]', 'data-set'), (n) => n.length === want.length, { timeoutMs: 20_000 })
  check('3. the character file\'s sets are listed, in the file\'s order', listed.join('|') === want.join('|'), listed.join('|'))
  const spells = await page.$eval('[data-testid="spell-sets-set"]', (el) => el.textContent ?? '').catch(() => '')
  check('3. …with spell names from the player\'s spells_us.txt', spells.includes('Courage'), spells)
  const line = await page.$eval('[data-testid="spell-sets-save-confirm"]', (el) => el.textContent ?? '').catch(() => '')
  check('3. the grey line names Options > Automations > "Save Set"', line.includes('Options > Automations > "Save Set"'), line)
  await page.click('[data-testid="spell-sets-backup-now"]')
  const said = await settle(() => page.$eval('[data-testid="spell-sets-backup-said"]', (el) => el.textContent ?? '').catch(() => ''), (t) => t !== '', { timeoutMs: 10_000 })
  check('3. Back up sets answers', said !== '', said)
  const toggle = await settle(
    () => page.$eval('[data-testid="spell-sets-backups-toggle"]', (el) => el.textContent ?? '').catch(() => ''),
    (t) => /Copies \([1-9]\d*\)/.test(t),
    { timeoutMs: 10_000 }
  )
  check('3. "Copies (n)" counts at least one copy', /Copies \([1-9]\d*\)/.test(toggle), toggle)
  await page.click('[data-testid="spell-sets-backups-toggle"]')
  const rows = await settle(() => countOf(page, '[data-testid="spell-sets-backup"]'), (n) => n > 0, { timeoutMs: 10_000 })
  check('3. …and opening it lists a copy', rows > 0, `${String(rows)} rows`)
  await shoot(app, page, '3-saved-sets-copies')
  return listed.length === want.length
}
