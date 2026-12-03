/**
 * Headless Electron integration test for THE QUESTS TAB (plans/2026-12-01-quests.md, Q1 to Q3).
 *
 * WIRING ONLY (WORKFLOW.md, "What belongs in e2e"): the tab mounts from the nav and lists quests,
 * typing reaches the list, a quest page shows its start card and graph, the plan page shows what was
 * added, a hand tick survives a remount and a relaunch, the Graph / List switch sits on the left, a
 * node's Done box ticks it without opening the panel, the legend's colour editor recolours a mark and
 * puts it back, and a log line reaches a graph node. What
 * the folds compute (browse order, graph layout, step states) is unit-tested in tests/*.test.mts.
 *
 * Quest and item names come from the committed quest data (Zimel's Blades (SoulFire)); the loot
 * line is the real shape (`--You have looted a X from Y's corpse.--`).
 *
 * Run: `npm run test:e2e -- quests`. Set `EQ_E2E_SHOTS=<folder>` for screenshots of the quest page
 * (graph, list, legend) to look at; nothing asserts on them.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { makeUserData, mainWindow, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture, type FixtureLog } from './logFixture.mjs'

const QUEST = "Zimel's Blades (SoulFire)"
const SEARCH = 'input[data-testid="quests-search"]'
const ROW = '[data-testid="quests-row"]'
const NODE = '[data-testid="quest-node"]'
const TICK_KEY = 'i:spider venom sac'
const LOOT_KEY = 'i:glowing sword hilt'
const LOOT_LINE = "--You have looted a Glowing Sword Hilt from Xicotl's corpse.--"

const nodeSel = (key: string): string => `${NODE}[data-key="${key}"]`
const rowCount = (page: Page): Promise<number> => page.evaluate((s) => document.querySelectorAll(s).length, ROW)
const stateOf = (page: Page, key: string): Promise<string | null> =>
  page.evaluate((s) => document.querySelector(s)?.getAttribute('data-state') ?? null, nodeSel(key))
const countText = (page: Page): Promise<string> =>
  page.evaluate(() => document.querySelector('[data-testid="quests-count"]')?.textContent ?? '')

async function openTab(page: Page): Promise<boolean> {
  await page.click('[data-testid="nav-quests"]', { timeout: 30_000 })
  const shown = await page.waitForSelector('[data-testid="quests-browse"]', { timeout: 60_000 }).then(
    () => true,
    () => false
  )
  const rows = await settle(() => rowCount(page), (n) => n > 0, { timeoutMs: 30_000 })
  return check('the Quests tab mounts from the nav and lists quests', shown && rows > 0, `rows=${String(rows)}`)
}

async function openQuest(page: Page, name: string): Promise<boolean> {
  if (await page.$('[data-testid="quests-to-list"]')) await page.click('[data-testid="quests-to-list"]')
  await page.fill(SEARCH, name)
  const page_ = await settle(
    () => page.evaluate((n) => document.querySelector(`[data-testid="quests-row"][data-page="${n.replace(/"/g, '\\"')}"]`) !== null, name),
    (found) => found,
    { timeoutMs: 15_000 }
  )
  if (!page_) return false
  await page.evaluate((n) => {
    const row = document.querySelector(`[data-testid="quests-row"][data-page="${n.replace(/"/g, '\\"')}"]`)
    ;(row?.querySelector('button.MuiButtonBase-root:not([data-testid])') as HTMLElement | null)?.click()
  }, name)
  return page.waitForSelector('[data-testid="quests-page"]', { timeout: 15_000 }).then(
    () => true,
    () => false
  )
}

async function stepSearch(page: Page): Promise<void> {
  const total = await rowCount(page)
  const totalText = await countText(page)
  await page.fill(SEARCH, 'bone chips')
  const narrowed = await settle(() => countText(page), (t) => t !== totalText, { timeoutMs: 15_000 })
  const rows = await rowCount(page)
  check('typing in the search narrows the list', narrowed !== totalText && rows > 0 && rows < total, `${totalText} -> ${narrowed}`)
}

async function stepPage(page: Page): Promise<void> {
  if (!check('opening a quest shows its page', await openQuest(page, QUEST))) return
  const start = await page.$('[data-testid="quests-start"]')
  const nodes = await settle(() => page.evaluate((s) => document.querySelectorAll(s).length, NODE), (n) => n > 0, { timeoutMs: 15_000 })
  check('the page shows the start card', start !== null)
  check('the page draws at least one graph node', nodes > 0, `nodes=${String(nodes)}`)
}

async function stepPlan(page: Page): Promise<void> {
  await page.click('[data-testid="quests-plan-toggle"]')
  await page.waitForSelector('[data-testid="quests-nav-plan"]', { timeout: 10_000 })
  await page.click('[data-testid="quests-nav-plan"]')
  const chips = await settle(
    () => page.evaluate(() => [...document.querySelectorAll('[data-testid="quest-plan-chip"]')].map((c) => c.getAttribute('data-page'))),
    (c) => c.length > 0,
    { timeoutMs: 15_000 }
  )
  check('adding a quest to the plan shows it on the plan page', chips.includes(QUEST), chips.join(','))
  const nodes = await settle(() => page.evaluate((s) => document.querySelectorAll(s).length, NODE), (n) => n > 0, { timeoutMs: 15_000 })
  check('the plan page draws the merged graph', nodes > 0, `nodes=${String(nodes)}`)
}

/** Open the node's panel on the quest's own page and flip Done. */
async function tickByHand(page: Page): Promise<boolean> {
  await page.evaluate((s) => (document.querySelector(s) as HTMLElement | null)?.click(), nodeSel(TICK_KEY))
  const sw = 'input[data-testid="quest-node-done"]'
  await page.waitForSelector(sw, { timeout: 10_000 })
  await page.evaluate((s) => (document.querySelector(s) as HTMLElement).click(), sw)
  return (await settle(() => stateOf(page, TICK_KEY), (s) => s === 'done', { timeoutMs: 10_000 })) === 'done'
}

async function stepTick(page: Page): Promise<void> {
  if (!check('the quest page opens again from the list', await openQuest(page, QUEST))) return
  await settle(() => page.evaluate((s) => document.querySelectorAll(s).length, NODE), (n) => n > 0, { timeoutMs: 15_000 })
  check('ticking a step Done by hand marks its node done', await tickByHand(page))
  await page.keyboard.press('Escape')
  await page.click('[data-testid="nav-overview"]')
  await page.waitForSelector('[data-testid="nav-quests"]')
  await page.click('[data-testid="nav-quests"]')
  const reopened = await openQuest(page, QUEST)
  const after = reopened ? await settle(() => stateOf(page, TICK_KEY), (s) => s === 'done', { timeoutMs: 10_000 }) : null
  check('the hand tick survives leaving the tab and coming back', after === 'done', String(after))
}

async function stepLog(page: Page, log: FixtureLog): Promise<void> {
  const before = await stateOf(page, LOOT_KEY)
  log.append(LOOT_LINE)
  const after = await settle(() => stateOf(page, LOOT_KEY), (s) => s === 'held', { timeoutMs: 30_000 })
  check('a looted item line from the log marks its node held', before !== 'held' && after === 'held', `${String(before)} -> ${String(after)}`)
}

/** A screenshot for a person to look at, only when `EQ_E2E_SHOTS` names a folder (never asserted on). */
async function shoot(page: Page, name: string, selector?: string): Promise<void> {
  const dir = process.env.EQ_E2E_SHOTS
  if (dir === undefined || dir === '') return
  mkdirSync(dir, { recursive: true })
  // a clip of the element's box, not an element shot: that waits for the element to be still, and
  // the graph pane re-measures its width for a while after it mounts
  const el = selector === undefined ? null : await page.$(selector)
  await el?.scrollIntoViewIfNeeded().catch(() => undefined)
  const box = (await el?.boundingBox()) ?? undefined
  const clip = box === undefined ? undefined : { x: Math.max(0, box.x), y: Math.max(0, box.y), width: box.width, height: box.height }
  await page.screenshot({ path: join(dir, `${name}.png`), timeout: 10_000, ...(clip === undefined ? {} : { clip }) }).catch((err: unknown) => console.log(`shot ${name}: ${String(err)}`))
}

const DONE_BOX = '[data-testid="quest-done-box"]'

/** A todo node's Done box (not the keys the other steps use), by its node key. */
const todoBoxKey = (page: Page): Promise<string | null> =>
  page.evaluate(
    ([box, skip]) => {
      for (const b of document.querySelectorAll(box)) {
        const key = b.getAttribute('data-key') ?? ''
        const node = document.querySelector(`[data-testid="quest-node"][data-key="${CSS.escape(key)}"]`)
        if (node?.getAttribute('data-state') === 'todo' && !skip.includes(key)) return key
      }
      return null
    },
    [DONE_BOX, [TICK_KEY, LOOT_KEY]] as const
  )

/** Plan D21 / D22 wiring: the Graph / List switch sits left of the heading, a node's Done box ticks it
 *  without opening the panel, the keyboard reaches it, and list rows carry the box too. */
async function stepDoneBox(page: Page): Promise<void> {
  const left = await page.evaluate(() => {
    const sw = document.querySelector('[data-testid="quest-mode-graph"]')?.getBoundingClientRect()
    const h = document.querySelector('[data-testid="quest-steps"] h2')?.getBoundingClientRect()
    return sw !== undefined && h !== undefined && sw.left < h.left
  })
  check('the Graph / List switch sits left of the steps heading', left)
  const key = await todoBoxKey(page)
  if (!check('a todo graph node carries a Done box', key !== null)) return
  const box = `${DONE_BOX}[data-key="${key ?? ''}"]`
  const label = await page.getAttribute(box, 'aria-label')
  check('the Done box has a name for screen readers', (label ?? '').startsWith('Done: '), String(label))
  await page.click(box)
  const done = await settle(() => stateOf(page, key ?? ''), (s) => s === 'done', { timeoutMs: 10_000 })
  const panel = await page.$('[data-testid="quest-node-panel"]')
  check('ticking the Done box marks the node done without opening the panel', done === 'done' && panel === null, `${String(done)} panel=${String(panel !== null)}`)
  await page.focus(box)
  await page.keyboard.press('Space')
  const back = await settle(() => stateOf(page, key ?? ''), (s) => s === 'todo', { timeoutMs: 10_000 })
  check('the keyboard reaches the Done box and Space unticks it', back === 'todo', String(back))
  await page.click('[data-testid="quest-mode-list"]')
  const rows = await settle(() => page.evaluate((s) => document.querySelectorAll(`[data-testid="quest-list"] ${s}`).length, DONE_BOX), (n) => n > 0, { timeoutMs: 10_000 })
  check('list rows carry the Done box too', rows > 0, `boxes=${String(rows)}`)
  await shoot(page, 'soulfire-list', '[data-testid="quest-steps"]')
  await page.click('[data-testid="quest-mode-graph"]')
  await page.waitForSelector(NODE, { timeout: 10_000 })
  await shoot(page, 'soulfire-page', '[data-testid="quests-page"]')
}

const LEGEND_KEY = 'eq.questMarkColors'
const hurtsFill = (page: Page): Promise<string | null> =>
  page.evaluate(() => document.querySelector('[data-testid="quest-legend-entry"][data-mark="hurts"] svg polygon')?.getAttribute('fill') ?? null)

/** Plan D20 wiring: the legend names the faction marks, Edit colours opens the picker, a pick recolours
 *  the mark and is kept per install, Back to defaults puts it back. */
async function stepLegend(page: Page): Promise<void> {
  const marks = await page.evaluate(() => [...document.querySelectorAll('[data-testid="quest-legend-entry"]')].map((e) => e.getAttribute('data-mark')))
  check('the legend names the faction and danger marks', ['needs', 'hurts', 'helps', 'danger'].every((m) => marks.includes(m)), marks.join(','))
  const before = await hurtsFill(page)
  await page.click('[data-testid="quest-legend-edit"]')
  const editor = await page.waitForSelector('[data-testid="quest-legend-editor"]', { timeout: 5_000 }).then(() => true, () => false)
  if (!check('Edit colours opens the colour picker', editor)) return
  const pick = await page.evaluate((b) => {
    const sw = [...document.querySelectorAll('[data-testid="quest-legend-swatch"][data-mark="hurts"]')].find((e) => e.getAttribute('data-hex') !== b)
    return sw?.getAttribute('data-hex') ?? null
  }, before)
  await page.click(`[data-testid="quest-legend-swatch"][data-mark="hurts"][data-hex="${pick ?? ''}"]`)
  const after = await settle(() => hurtsFill(page), (f) => f === pick, { timeoutMs: 5_000 })
  const kept = await page.evaluate((k) => localStorage.getItem(k), LEGEND_KEY)
  check('picking a colour recolours the mark and keeps the pick', after === pick && (kept ?? '').includes(pick ?? '#'), `${String(before)} -> ${String(after)}; stored ${String(kept)}`)
  await shoot(page, 'legend-editor', '[data-testid="quest-legend"]')
  await page.click('[data-testid="quest-legend-reset"]')
  const reset = await settle(() => hurtsFill(page), (f) => f === before, { timeoutMs: 5_000 })
  const cleared = await page.evaluate((k) => localStorage.getItem(k), LEGEND_KEY)
  check('Back to defaults puts the colour back', reset === before && cleared === null, `${String(reset)}; stored ${String(cleared)}`)
  await page.click('[data-testid="quest-legend-edit"]')
}

async function stepRelaunch(page: Page): Promise<void> {
  await page.waitForSelector('[data-testid="nav-quests"]', { timeout: 60_000 })
  // The tab reopens on the page it was left on (a quest), so it is not necessarily the list.
  await page.click('[data-testid="nav-quests"]', { timeout: 30_000 })
  await page.waitForSelector('[data-testid="quests-view"]', { timeout: 60_000 })
  const door = await settle(
    () => page.evaluate(() => (document.querySelector('[data-testid="quests-open-plan"]') ?? document.querySelector('[data-testid="quests-nav-plan"]'))?.textContent ?? ''),
    (t) => t !== '',
    { timeoutMs: 30_000 }
  )
  check('the plan survives a relaunch', door.startsWith('Plan (1)'), door)
  if (!(await openQuest(page, QUEST))) return
  const state = await settle(() => stateOf(page, TICK_KEY), (s) => s === 'done', { timeoutMs: 15_000 })
  check('the hand tick survives a relaunch', state === 'done', String(state))
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-copy.log')
  const userData = makeUserData()
  try {
    const first = await launchOnFixture(log, { userData })
    let page: Page | null = null
    try {
      page = await mainWindow(first.app)
      if ((process.env.EQ_E2E_SHOTS ?? '') !== '') await first.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.setContentSize(1600, 1400)))
      await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
      if (!(await openTab(page))) throw new Error('the Quests tab never listed quests - nothing below can be asserted')
      await stepSearch(page)
      await stepPage(page)
      await stepPlan(page)
      await stepTick(page)
      await stepDoneBox(page)
      await stepLegend(page)
      await stepLog(page, log)
      if (failures.length) await dumpArtifacts(page, 'quests-FAIL')
    } finally {
      await first.close()
    }
    const second = await launchOnFixture(log, { userData })
    try {
      page = await mainWindow(second.app)
      await stepRelaunch(page)
      if (failures.length) await dumpArtifacts(page, 'quests-FAIL-relaunch')
    } finally {
      await second.close()
    }
  } finally {
    await log.dispose()
    await removeUserData(userData)
  }
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error -', err)
  process.exitCode = 1
})
