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

/** For every step row deeper than 1: does a line one level up sit above it, before any line at its own
 *  level or shallower? (a child sits under its parent) */
const childrenUnderParents = (overlay: Page): Promise<{ deep: number; ok: number }> =>
  // no named functions inside: the bundler's name helper does not exist in the page
  overlay.evaluate(() => {
    const lines = [...document.querySelectorAll('[data-testid="quest-overlay-tree"] > *')]
    const lv = lines.map((e) => (e.getAttribute('data-testid') === 'quest-overlay-quest' ? 0 : Number(e.getAttribute('data-level') ?? '0')))
    let deep = 0
    let ok = 0
    lines.forEach((e, i) => {
      if (e.getAttribute('data-testid') !== 'quest-overlay-row' || lv[i] < 2) return
      deep++
      for (let j = i - 1; j >= 0; j--) {
        if (lv[j] === lv[i] - 1) {
          ok++
          return
        }
        if (lv[j] < lv[i] - 1) return
      }
    })
    return { deep, ok }
  })

/** The Next sort is a tree: a header per planned quest, rows at several levels, each child under its parent. */
export async function stepTree(overlay: Page, shoot: Shoot): Promise<void> {
  const tree = await settle(() => attr(overlay, OVERLAY, 'data-tree'), (v) => v === 'true', { timeoutMs: 30_000 })
  const headers = await countOf(overlay, '[data-testid="quest-overlay-quest"]')
  check('the Next sort draws the plan as a tree, a header per planned quest', tree === 'true' && headers === 1, `tree ${String(tree)}, headers ${String(headers)}`)
  const levels = await overlay.evaluate((r) => [...new Set([...document.querySelectorAll(r)].map((e) => e.getAttribute('data-level')))].length, ROW)
  const nest = await childrenUnderParents(overlay)
  check('steps sit at several levels, each child under its parent', levels >= 3 && nest.deep > 0 && nest.ok === nest.deep, `levels ${String(levels)}; ${String(nest.ok)} of ${String(nest.deep)} under a parent`)
  await shoot(overlay, 'tree-next-ready')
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

/** Focus shows its steps with their ancestors as dimmed context rows. */
export async function stepFocusContext(overlay: Page): Promise<void> {
  const ctx = await countOf(overlay, `${ROW}[data-context="true"], [data-testid="quest-overlay-context"]`)
  const steps = await countOf(overlay, `${ROW}:not([data-context])`)
  check('Focus shows its steps with their parents as dimmed context', ctx > 0 && steps > 0, `${String(steps)} steps, ${String(ctx)} context`)
}

const stepZones = (overlay: Page): Promise<string[]> => overlay.evaluate((r) => [...document.querySelectorAll(`${r}:not([data-context])`)].map((e) => e.getAttribute('data-zone') ?? ''), ROW)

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
