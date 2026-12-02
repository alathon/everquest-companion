/**
 * spellSetsSteps.mts — the Spells > Spell sets steps of spell-sets.e2e.mts (fork #13): the tab and
 * its three panes, the Suggested set's chips and boxes, a saved set beside it, and the Saved Set
 * Workbench with its copies.
 * The workbench's edits and send, the restore and the overlay are in spellSetsWriteSteps.mts.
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

/**
 * STEP 1: Spells > Spell sets mounts with its three panes: the suggested set first, the reference
 * ("Newest version of each spell line") on its own "Spell lines" pane (owner, 2026-12-01: "way too
 * much information on 1 tab"), one level for both.
 */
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
  check(
    '1. …with the three panes "Suggested", "Saved Set Workbench" and "Spell Lines" (owner, 2026-12-01)',
    panes.join('|') === 'Suggested|Saved Set Workbench|Spell Lines',
    panes.join('|')
  )
  // Level 50, typed: the log names none, and the suggested set is shared with Fill and the overlay.
  await page.fill('[data-testid="spell-lines-level"]', '50')
  const suggest = await settle(() => countOf(page, '[data-testid="spell-suggest"]'), (n) => n === 1, { timeoutMs: 20_000 })
  check('1. the Suggested set pane holds the suggested set', suggest === 1)
  check('1. …and no longer the reference list under it', (await countOf(page, '[data-testid="spell-lines-heading"]')) === 0)
  await page.click('[data-testid="spell-lines-pane-ref"]')
  const picks = await settle(() => countOf(page, '[data-testid="spell-lines-pick"]'), (n) => n > 0, { timeoutMs: 20_000 })
  check('1. the shipped spell lines reach the Spell lines pane for the pinned class (Cleric 50)', picks > 0, `${String(picks)} rows`)
  const heading = await page.$eval('[data-testid="spell-lines-heading"]', (el) => el.textContent ?? '').catch(() => '')
  check('1. …under "Newest version of each spell line"', heading === 'Newest version of each spell line', heading)
  const level = await page.$eval('[data-testid="spell-lines-level"]', (el) => (el as HTMLInputElement).value).catch(() => '')
  check('1. …at the level typed on the Suggested set pane (one level for both)', level === '50', level)
  await shoot(app, page, '1-spell-lines-pane')
  await page.click('[data-testid="spell-lines-pane-lines"]')
  await settle(() => countOf(page, '[data-testid="spell-suggest"]'), (n) => n === 1, { timeoutMs: 15_000 })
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
  // A cleric has no pet buff, so no Pet chip (it shows for classes that have one).
  check('2. the Suggested set has its Buffs / Heals / Combat chips, and no Pet chip for a cleric', chips === 3, `${String(chips)} chips`)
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

const PAIR = '[data-testid="spell-suggest-compare-pair"]'
/** Matched rows first, then yours alone, then the suggestion's alone (pairSavedWithSuggested). */
const PAIR_ORDER: Record<string, number> = { same: 0, older: 1, yours: 2, suggested: 3 }

/** One side by side row as the screen draws it: its kind, both names, and whether a filled cell is dimmed. */
interface PairSeen {
  kind: string
  saved: string
  suggested: string
  dimmed: boolean[]
}

function pairsSeen(page: Page): Promise<PairSeen[]> {
  return page
    .$$eval(PAIR, (els) =>
      els.map((e) => ({
        kind: e.getAttribute('data-kind') ?? '',
        saved: e.getAttribute('data-saved') ?? '',
        suggested: e.getAttribute('data-suggested') ?? '',
        dimmed: [...e.children].filter((c) => c.getAttribute('data-empty') === null).map((c) => Number(getComputedStyle(c).opacity) < 1)
      }))
    )
    .catch(() => [])
}

/**
 * STEP 2d: "Compare a saved set" lays Gamma Heals (Minor Healing, Light Healing, Healing) beside the
 * Heals suggestion (owner, 2026-11-30): each spell once on its side, matched rows first, only the
 * same ones dimmed, an older rung across from its newer one, and the summary line on top.
 */
async function stepCompare(app: ElectronApplication, page: Page): Promise<void> {
  const heals = await suggested(page, 'heal')
  const picker = '[data-testid="spell-suggest-compare"] [role="combobox"]'
  const there = await settle(() => countOf(page, picker), (n) => n === 1, { timeoutMs: 15_000 })
  check('2. "Compare a saved set" is offered once the file\'s sets are read', there === 1)
  if (there !== 1) return
  await page.click(picker)
  // Slot 3 is Gamma Heals (spellSetsFixture.mts); the key ends in the slot whatever the label says.
  await page.click('li[role="option"][data-value$="|3"]', { timeout: 10_000 })
  const rows = await settle(() => pairsSeen(page), (r) => r.length > 0, { timeoutMs: 10_000 })
  const gamma = FIXTURE_SETS[2].gems.length
  const left = rows.map((r) => r.saved).filter((s) => s !== '')
  const right = rows.map((r) => r.suggested).filter((s) => s !== '')
  check('2. the side by side puts each of the saved set\'s spells once on the left', left.length === gamma && new Set(left).size === gamma, left.join(', '))
  check('2. …and each suggested gem once on the right', right.length === heals.length && right.every((n) => heals.includes(n)), right.join(', '))
  const order = rows.map((r) => PAIR_ORDER[r.kind] ?? 9)
  check('2. matched rows first, then yours alone, then the suggestion\'s alone', order.every((o, i) => i === 0 || o >= order[i - 1]), rows.map((r) => r.kind).join(', '))
  check('2. only the same spells are dimmed', rows.every((r) => r.dimmed.every((d) => d === (r.kind === 'same'))), JSON.stringify(rows))
  const older = rows.find((r) => r.kind === 'older')
  check('2. an older rung of the heal line sits across from its newer suggested rung', older !== undefined, rows.map((r) => `${r.saved}|${r.suggested}`).join('; '))
  const note = await page.$eval('[data-testid="spell-suggest-older"]', (el) => el.textContent ?? '').catch(() => '')
  check('2. …marked "older rung: upgrade to"', note.startsWith('older rung: upgrade to '), note)
  const summary = await page.$eval('[data-testid="spell-suggest-compare-summary"]', (el) => el.textContent ?? '').catch(() => '')
  check('2. the summary line says how many are the same and what only each side has', /^\d+ of \d+ the same; .*\d+ only in yours; \d+ only in the suggestion\.$/.test(summary), summary)
  const head = await page.$eval('[data-testid="spell-suggest-compare-yours"]', (el) => el.textContent ?? '').catch(() => '')
  check('2. the left column is headed with the saved set\'s name', head.startsWith('Your set: ') && head.includes('Gamma Heals'), head)
  await reveal(page, '[data-testid="spell-suggest-compare"]')
  await shoot(app, page, '2-compare-saved-set')
}

/**
 * STEP 2e: what the Loadout tab had, on the suggested set (owner, 2026-11-30: "loadout and spell set
 * should be combined into 1"). Buffs: the totals panel beside the list and the stacking line;
 * Combat: a gem's figures; Simulate upgrade on both. Pictures: merged-buffs, merged-combat.
 */
async function stepMerged(app: ElectronApplication, page: Page): Promise<void> {
  await suggested(page, 'buff')
  const panel = await settle(() => countOf(page, '[data-testid="buff-stats"]'), (n) => n === 1, { timeoutMs: 10_000 })
  check('2. Buffs: the "From your buffs" totals sit beside the list', panel === 1, `${String(panel)} panels`)
  const rows = await countOf(page, '[data-testid="buff-stat-row"]')
  check('2. …and add up at least one stat', rows > 0, `${String(rows)} rows`)
  check('2. Buffs: the stacking line says how sure it is', (await countOf(page, '[data-testid="spell-suggest-certainty"]')) === 1)
  check('2. Buffs: Simulate upgrade is there', (await countOf(page, '[data-testid="spell-suggest-tier"]')) === 1)
  const zero = await page.$eval('[data-testid="spell-suggest-tier-label"]', (el) => el.textContent ?? '').catch(() => '')
  check('2. …and at 0 it says "your ranks", not "base ranks"', zero === 'your ranks', zero)
  check('2. Buffs: the group strip is there', (await countOf(page, '[data-testid="loadout-party"]')) === 1)
  await reveal(page, '[data-testid="spell-suggest"]')
  await shoot(app, page, 'merged-buffs')
  await suggested(page, 'damage')
  const figures = await settle(
    () => page.$$eval('[data-testid="spell-suggest-figures"]', (els) => els.map((e) => e.textContent ?? '')).catch(() => [] as string[]),
    (t) => t.length > 0,
    { timeoutMs: 10_000 }
  )
  check('2. Combat: a gem shows its figures (dmg · dps · mana)', figures.some((t) => /\d+ dmg · \d+ dps · \d+ mana/.test(t)), figures.slice(0, 2).join(' | '))
  check('2. Combat: no totals panel beside a cast set', (await countOf(page, '[data-testid="buff-stats"]')) === 0)
  await reveal(page, '[data-testid="spell-suggest"]')
  await shoot(app, page, 'merged-combat')
}

/** STEP 2: the Suggested set. Returns the Heals names for the spell table Fill will read. */
export async function stepSuggested(app: ElectronApplication, page: Page): Promise<string[]> {
  const mounted = await settle(() => countOf(page, '[data-testid="spell-suggest"]'), (n) => n === 1, { timeoutMs: 15_000 })
  check('2. the Suggested set mounts', mounted === 1)
  if (mounted !== 1) return []
  const heals = await stepChips(page)
  await reveal(page, '[data-testid="spell-lines-view"]')
  await shoot(app, page, '2-suggested-heals')
  await stepUndead(app, page)
  await stepShowRanks(page)
  await stepCompare(app, page)
  await stepMerged(app, page)
  return heals
}

/** STEP 3: the Saved Set Workbench: the file's sets listed, the first one's gems, the Save Set line, Copies with Back up sets. */
export async function stepSavedSets(app: ElectronApplication, page: Page): Promise<boolean> {
  await page.click('[data-testid="spell-lines-pane-sets"]')
  const want = FIXTURE_SETS.map((s) => s.name)
  const listed = await settle(() => attrs(page, '[data-testid="spell-sets-set"]', 'data-set'), (n) => n.length === want.length, { timeoutMs: 20_000 })
  check('3. the character file\'s sets are listed, in the file\'s order', listed.join('|') === want.join('|'), listed.join('|'))
  const gems = await attrs(page, '[data-testid="spell-sets-slot"]', 'data-spell')
  check('3. …the first set is picked, its 14 gems with names from the player\'s spells_us.txt', gems.length === 14 && gems.includes('Courage'), gems.join(', '))
  check('3. there is no Edit sets step any more (owner, 2026-12-01)', (await countOf(page, '[data-testid="spell-sets-edit"]')) === 0)
  const status = await page.$eval('[data-testid="spell-sets-status"]', (el) => el.textContent ?? '').catch(() => '')
  check('3. the bar says the sets match the game file', status === 'All sets match the game file.', status)
  const palette = await settle(() => countOf(page, '[data-testid="spell-sets-palette-spell"]'), (n) => n > 0, { timeoutMs: 20_000 })
  check('3. the palette holds the suggested Buffs for Cleric 50', palette > 0, `${String(palette)} spells`)
  const line = await page.$eval('[data-testid="spell-sets-save-confirm"]', (el) => el.textContent ?? '').catch(() => '')
  check('3. the grey line names Options > Automations > "Save Set"', line.includes('Options > Automations > "Save Set"'), line)
  await shoot(app, page, '3-workbench')
  await page.click('[data-testid="spell-sets-copies"]')
  await settle(() => countOf(page, '[data-testid="spell-sets-copies-dialog"]'), (n) => n === 1, { timeoutMs: 5_000 })
  await page.click('[data-testid="spell-sets-backup-now"]')
  const said = await settle(() => page.$eval('[data-testid="spell-sets-backup-said"]', (el) => el.textContent ?? '').catch(() => ''), (t) => t !== '', { timeoutMs: 10_000 })
  check('3. Copies: Back up sets answers', said !== '', said)
  const rows = await settle(() => countOf(page, '[data-testid="spell-sets-backup"]'), (n) => n > 0, { timeoutMs: 10_000 })
  check('3. …and the dialog lists a copy', rows > 0, `${String(rows)} rows`)
  await shoot(app, page, '3-saved-sets-copies')
  await page.click('[data-testid="spell-sets-copies-close"]')
  await settle(() => countOf(page, '[data-testid="spell-sets-copies-dialog"]'), (n) => n === 0, { timeoutMs: 5_000 })
  return listed.length === want.length
}
