// Steps of tests/e2e/quest-overlay.e2e.mts for the overlay's tree (owner, 2026-12-02: "I meant a tree view
// list, with indented substeps") and its This zone chip (owner: "should be able to hae a chip/button/filter
// for "this zone""), kept apart so the spec stays under the file-length rule. `shoot` is the spec's own
// capturePage picture helper, handed in.

import type { Page } from 'playwright-core'
import { check, countOf, settle } from './appHarness.mjs'
import type { FixtureLog } from './logFixture.mjs'

const OVERLAY = '[data-testid="quest-overlay"]'
const ROW = '[data-testid="quest-overlay-row"]'
const attr = (p: Page, sel: string, name: string): Promise<string | null> => p.$eval(sel, (el, n) => el.getAttribute(n), name).catch(() => null)

export type Shoot = (p: Page, name: string) => Promise<void>

/** Every "then" line names a step: where that step is drawn, it is BELOW the line (a feeder is always
 *  above the step it feeds). No named functions inside: the bundler's name helper is not in the page. */
const feedersAbove = (overlay: Page): Promise<{ thens: number; checked: number; ok: number }> =>
  overlay.evaluate(() => {
    const lines = [...document.querySelectorAll('[data-testid="quest-overlay-tree"] > *')]
    let thens = 0
    let checked = 0
    let ok = 0
    lines.forEach((e, i) => {
      if (e.getAttribute('data-testid') !== 'quest-overlay-then') return
      thens++
      const key = e.getAttribute('data-key')
      const at = lines.findIndex((x) => x.getAttribute('data-testid') === 'quest-overlay-row' && x.getAttribute('data-key') === key)
      if (at < 0) return
      checked++
      if (at > i) ok++
    })
    return { thens, checked, ok }
  })

/** The Next sort in doing order (owner, 2026-12-02: "Ready should HIDE quests that are not doable";
 *  the tree read backwards): with Ready on only doable steps, no greyed parents, a "then" line naming
 *  what they lead to, each feeder above the step it feeds. */
export async function stepTree(overlay: Page, shoot: Shoot): Promise<void> {
  const tree = await settle(() => attr(overlay, OVERLAY, 'data-tree'), (v) => v === 'true', { timeoutMs: 30_000 })
  const headers = await countOf(overlay, '[data-testid="quest-overlay-quest"]')
  check('the Next sort draws the plan under a header per planned quest', tree === 'true' && headers === 1, `tree ${String(tree)}, headers ${String(headers)}`)
  const dim = await countOf(overlay, `${ROW}[data-context], [data-testid="quest-overlay-context"], [data-testid="quest-overlay-not-ready"]`)
  const held = await overlay.evaluate(() => document.querySelector('[data-testid="quest-overlay-quest-not-ready"]')?.textContent ?? '')
  check('Ready on draws no greyed parent and no not-ready line; the header says how many are held back', dim === 0 && /\d+ not ready/.test(held), `greyed ${String(dim)}; "${held}"`)
  const order = await feedersAbove(overlay)
  check('"then" lines name what the steps lead to, and a feeder is always above the step it feeds', order.thens > 0 && order.ok === order.checked, `${String(order.thens)} then lines; ${String(order.ok)} of ${String(order.checked)} below`)
  await shoot(overlay, 'order-next-ready')
  await stepReveal(overlay, shoot)
}

/** Owner, 2026-12-02: a click on the quest header's "N not ready" shows that quest's held-back steps in
 *  place, dimmed (Ready stays on), without folding the quest; a second click hides them again. */
async function stepReveal(overlay: Page, shoot: Shoot): Promise<void> {
  const NR = '[data-testid="quest-overlay-quest-not-ready"]'
  const before = await countOf(overlay, ROW)
  await overlay.click(NR)
  const shown = await settle(() => countOf(overlay, ROW), (n) => n > before, { timeoutMs: 10_000 })
  const open = await attr(overlay, NR, 'data-revealed')
  const folded = await attr(overlay, '[data-testid="quest-overlay-quest"]', 'data-collapsed')
  check(`the header's "N not ready" shows that quest's held-back steps in place, without folding it`, shown > before && open === 'true' && folded === 'false' && (await attr(overlay, OVERLAY, 'data-ready')) === 'true', `${String(before)} -> ${String(shown)}; revealed ${String(open)}; folded ${String(folded)}`)
  await shoot(overlay, 'order-revealed')
  await overlay.click(NR)
  const back = await settle(() => countOf(overlay, ROW), (n) => n === before, { timeoutMs: 10_000 })
  check('…and a second click hides them again', back === before, `${String(back)} of ${String(before)}`)
}

/** With Ready off every open step shows in doing order, the not-ready ones in place, stepped in. */
export async function stepReadyOffOrder(overlay: Page, shoot: Shoot): Promise<void> {
  // owner 2026-12-05: one Next at the top, the rest numbered and flat; a "then" line only for a step not drawn
  const levels = await overlay.evaluate((r) => [...new Set([...document.querySelectorAll(r)].map((e) => e.getAttribute('data-level')))].join(','), ROW)
  const nums = await countOf(overlay, '[data-testid="quest-overlay-num"]')
  const next = await countOf(overlay, '[data-testid="quest-overlay-next"]')
  const order = await feedersAbove(overlay)
  check('Ready off: one Next, every other open step numbered in doing order, flat, no "then" line above a step it names', next === 1 && nums > 0 && levels === '0' && order.ok === order.checked, `next ${String(next)}; ${String(nums)} numbered; levels ${levels}; ${String(order.ok)} of ${String(order.checked)}`)
  await shoot(overlay, 'order-next-all')
}

/** A row ticked in the tree keeps its place: the same level, the same line above it. */
export async function stepTickKeepsTree(overlay: Page, key: string, tick: () => Promise<void>): Promise<void> {
  const where = (): Promise<string> =>
    overlay.evaluate((k) => {
      const e = document.querySelector(`[data-testid="quest-overlay-row"][data-key="${CSS.escape(k)}"]`)
      return `${e?.getAttribute('data-level') ?? '?'}|${e?.previousElementSibling?.getAttribute('data-key') ?? e?.previousElementSibling?.getAttribute('data-quest') ?? ''}`
    }, key)
  const before = await where()
  await tick()
  await settle(() => attr(overlay, `${ROW}[data-key="${key}"]`, 'data-state'), (s) => s === 'done', { timeoutMs: 15_000 })
  const after = await where()
  check('ticking a step in the tree keeps it in its place, struck', before === after && !before.startsWith('?'), `${before} -> ${after}`)
}

/** Focus shows its steps with no ancestor rows; the "then" line is the context. */
export async function stepFocusContext(overlay: Page): Promise<void> {
  const ctx = await countOf(overlay, `${ROW}[data-context="true"], [data-testid="quest-overlay-context"]`)
  const thens = await countOf(overlay, '[data-testid="quest-overlay-then"]')
  const steps = await countOf(overlay, ROW)
  check('Focus shows its steps with no ancestor rows, a "then" line for context', ctx === 0 && steps > 0 && thens > 0, `${String(steps)} steps, ${String(ctx)} context, ${String(thens)} then`)
}

const stepZones = (overlay: Page): Promise<string[]> => overlay.evaluate((r) => [...document.querySelectorAll(r)].map((e) => e.getAttribute('data-zone') ?? ''), ROW)

/** This zone: the chip narrows the list to the player's zone (ancestors as context) and follows a zone line live. */
export async function stepThisZone(overlay: Page, log: FixtureLog, shoot: Shoot): Promise<void> {
  const all = await countOf(overlay, ROW)
  log.append('You have entered North Freeport.')
  const enabled = await settle(() => overlay.evaluate(() => (document.querySelector('[data-testid="quest-overlay-here"]') as HTMLButtonElement | null)?.disabled === false), (v) => v, { timeoutMs: 20_000 })
  if (!check('This zone is on offer once the app knows the zone', enabled)) return
  await overlay.click('[data-testid="quest-overlay-here"]')
  const zones = await settle(() => stepZones(overlay), (z) => z.length > 0 && z.every((x) => x === 'North Freeport'), { timeoutMs: 15_000 })
  const shown = await countOf(overlay, ROW)
  const noZone = await overlay.evaluate(() => document.querySelector('[data-testid="quest-overlay-no-zone"]')?.textContent ?? '')
  check('This zone narrows the list to the steps in North Freeport', zones.length > 0 && zones.every((x) => x === 'North Freeport') && shown < all, `${String(all)} -> ${String(shown)}; ${zones.join(',')}; "${noZone}"`)
  check('…and counts the steps with no fixed zone it left out', /\d+ steps? with no fixed zone/.test(noZone), noZone)
  await shoot(overlay, 'tree-this-zone')
  log.append('You have entered West Freeport.')
  const moved = await settle(() => stepZones(overlay), (z) => z.length > 0 && z.every((x) => x === 'West Freeport'), { timeoutMs: 20_000 })
  check('zoning changes the list without a click', moved.length > 0 && moved.every((x) => x === 'West Freeport'), moved.join(','))
  await overlay.click('[data-testid="quest-overlay-here"]')
  await settle(() => countOf(overlay, ROW), (n) => n === all, { timeoutMs: 10_000 })
}

/** A plan of two quests: two headers, the second quest's shared step shown as "(shown above)". */
export async function stepTwoQuests(page: Page, overlay: Page, shoot: Shoot): Promise<void> {
  await page.click('[data-testid="nav-quests"]')
  if (await page.$('[data-testid="quests-to-list"]')) await page.click('[data-testid="quests-to-list"]')
  await page.fill('input[data-testid="quests-search"]', 'The Torrid Corruptor')
  const row = '[data-testid="quests-row"][data-page="The Torrid Corruptor"] [data-testid="quests-row-plan"]'
  await page.waitForSelector(row, { timeout: 15_000 })
  await page.click(row)
  const headers = await settle(() => countOf(overlay, '[data-testid="quest-overlay-quest"]'), (n) => n === 2, { timeoutMs: 20_000 })
  check('a plan of two quests is two headers in the tree', headers === 2, String(headers))
  await shoot(overlay, 'tree-two-quests')
  // fold the first quest: its header stays, its steps go, and the second quest comes into view
  const first = '[data-testid="quest-overlay-quest"] >> nth=0'
  await overlay.click(first)
  const folded = await settle(() => attr(overlay, '[data-testid="quest-overlay-quest"]', 'data-collapsed'), (v) => v === 'true', { timeoutMs: 10_000 })
  check('a quest header folds its steps', folded === 'true', String(folded))
  await shoot(overlay, 'tree-two-quests-folded')
  await overlay.click(first)
  await page.click(row)
}
