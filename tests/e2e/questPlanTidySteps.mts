// Steps of tests/e2e/quests.e2e.mts for the Plan page tidy (owner, relayed 2026-12-02, on a screenshot
// of the Plan page with three quests: "there is a BARRAGE of information here, can we clean this up
// somehow?"; then "These buttons need to be DIRECTLY ABOVE the graph/list, not above all that noise.").
// With SoulFire, The Fiery Avenger and The Torrid Corruptor planned, at the app's default window size:
// the Next / Then cards start within the first screen; the order and faction folds start folded, an
// unmet need still shows while folded, each opens to its full text (the Factions panel, the quest page's own
// since 2026-12-05: receipt rows, then "Needs" a need per line; a long receipt "Show all N"), and each choice
// survives a reload;
// the Graph / List row sits directly on the graph (Plan page and quest page). The pixel numbers are
// printed for the owner's report; what the folds count is unit-tested (questsPlanFold.test.mts).

import type { Page } from 'playwright-core'
import { check, note, settle } from './appHarness.mjs'
import { NODE, QUEST, openQuest, shoot } from './questsSteps.mjs'
import { QUEST_RECEIPT_TOP } from '../../src/shared/quests/questPageView'

const EXTRA = ['The Fiery Avenger', 'The Torrid Corruptor']
/** The app's first-launch window (src/main/windowState.ts DEFAULT_MAIN_WINDOW_SIZE; frameless, so it is the content). */
const DEFAULT_SIZE = { width: 1280, height: 860 }
const ORDER = 'quest-plan-order'
const FACTIONS = 'quest-faction-fold'

const planned = (page: Page): Promise<string> => page.evaluate(() => document.querySelector('[data-testid="quests-plan-toggle"]')?.textContent ?? '')
const foldOpen = (page: Page, id: string): Promise<string | null> => page.evaluate((t) => document.querySelector(`[data-testid="${t}"]`)?.getAttribute('data-open') ?? null, id)

/** Add (or take out) a quest from its own page; true when it ends as asked. */
async function setPlanned(page: Page, name: string, want: boolean): Promise<boolean> {
  if (!(await openQuest(page, name))) return false
  const now = await settle(() => planned(page), (t) => t !== '', { timeoutMs: 10_000 })
  if (now.includes('In plan') !== want) await page.click('[data-testid="quests-plan-toggle"]')
  const end = await settle(() => planned(page), (t) => t.includes('In plan') === want, { timeoutMs: 10_000 })
  return end.includes('In plan') === want
}

async function toPlan(page: Page): Promise<void> {
  // After a reload the tab says "Loading quest data…" before any route draws; a door picked then was
  // neither, and the click waited out its 30 s on a button the restored Plan page never shows (2026-12-05:
  // red alone on main_community, and in the whole spec once a change moved the timing).
  await page.waitForSelector('[data-testid="quest-plan"], [data-testid="quests-browse"], [data-testid="quests-page"]', { timeout: 30_000 })
  if ((await page.$('[data-testid="quest-plan"]')) === null) {
    const door = (await page.$('[data-testid="quests-nav-plan"]')) === null ? '[data-testid="quests-open-plan"]' : '[data-testid="quests-nav-plan"]'
    await page.click(door)
  }
  await page.waitForSelector('[data-testid="quest-plan"]', { timeout: 15_000 })
  await settle(() => page.evaluate((s) => document.querySelectorAll(s).length, NODE), (n) => n > 0, { timeoutMs: 15_000 })
  await page.waitForSelector('[data-testid="quest-next"], [data-testid="quest-next-done"]', { timeout: 15_000 })
}

interface Layout {
  /** the plan page's top, the first Next card's top and bottom, the graph's top, the window height (px, page scrolled to the top) */
  pageTop: number
  tileTop: number
  tileBottom: number
  graphTop: number
  innerHeight: number
}

/** Scroll every scrolling box to the top, then measure where things sit. */
function measure(page: Page): Promise<Layout | null> {
  return page.evaluate(() => {
    // no named inner functions here: the test bundler wraps them in a helper the page does not have
    for (const el of document.querySelectorAll('*')) if (el.scrollTop > 0) el.scrollTop = 0
    const plan = document.querySelector('[data-testid="quest-plan"]')?.getBoundingClientRect()
    const tile = document.querySelector('[data-testid="quest-next"], [data-testid="quest-next-done"]')?.getBoundingClientRect()
    const graph = document.querySelector('[data-testid="quest-graph"], [data-testid="quest-list"]')?.getBoundingClientRect()
    if (plan === undefined || tile === undefined || graph === undefined) return null
    return { pageTop: Math.round(plan.top), tileTop: Math.round(tile.top), tileBottom: Math.round(tile.bottom), graphTop: Math.round(graph.top), innerHeight: window.innerHeight }
  })
}

/** The Graph / List row's bottom against the graph's (or list's) top, and the first drawn block after the row. */
function barOnGraph(page: Page): Promise<{ gap: number; next: string } | null> {
  return page.evaluate(() => {
    const bar = document.querySelector('[data-testid="quest-steps-bar"]')
    const target = document.querySelector('[data-testid="quest-graph"], [data-testid="quest-list"]')
    if (bar === null || target === null) return null
    let el = bar.nextElementSibling
    while (el !== null && el.getBoundingClientRect().height === 0) el = el.nextElementSibling
    const next = el === null ? 'none' : el === target || el.contains(target) ? 'graph' : (el.getAttribute('data-testid') ?? el.tagName)
    return { gap: Math.round(target.getBoundingClientRect().top - bar.getBoundingClientRect().bottom), next }
  })
}

async function checkBar(page: Page, where: string): Promise<void> {
  const b = await barOnGraph(page)
  check(`the Graph / List row sits directly on the graph (${where})`, b !== null && b.next === 'graph' && b.gap >= 0 && b.gap <= 16, JSON.stringify(b))
}

/** Folded: the summaries say what is behind them, an unmet need shows. Opened: the full text. */
async function checkFolds(page: Page): Promise<void> {
  const folded = [await foldOpen(page, ORDER), await foldOpen(page, FACTIONS)]
  check('the order notes and the faction list start folded', folded.every((f) => f === 'false'), folded.join(','))
  const unmet = await page.evaluate((t) => Number(document.querySelector(`[data-testid="${t}"]`)?.getAttribute('data-unmet') ?? '0'), FACTIONS)
  const shown = await page.evaluate(() => [...document.querySelectorAll('[data-testid="quest-faction-unmet"]')].filter((e) => e.getBoundingClientRect().height > 0).length)
  check('a need the player does not meet is visible while the faction list is folded', unmet > 0 && shown === unmet, `unmet ${String(unmet)}, shown ${String(shown)}`)
  await page.mouse.move(0, 0)
  await shoot(page, 'plan-tidy-folded')
  await page.click(`[data-testid="${ORDER}-toggle"]`)
  const notes = await settle(() => page.evaluate(() => document.querySelectorAll('[data-testid="quest-plan-conflict"]').length), (n) => n > 0, { timeoutMs: 5_000 })
  const said = await page.evaluate((t) => Number(document.querySelector(`[data-testid="${t}"]`)?.getAttribute('data-count') ?? '-1'), ORDER)
  check('"Order matters" opens to every note, as many as its line says', notes > 0 && notes === said, `${String(notes)} notes, line says ${String(said)}`)
  await page.click(`[data-testid="${FACTIONS}-toggle"]`)
  await settle(() => page.evaluate(() => document.querySelector('[data-testid="quest-faction-fold"] [data-testid="quest-factions-body"]') !== null), (v) => v, { timeoutMs: 5_000 })
  await checkFactionBody(page, unmet)
  await shoot(page, 'plan-tidy-open')
}

interface FactionBody {
  /** needs not met in the opened panel (data-met="false"), one per line */
  unmet: number
  /** the Needs section sits under the receipt rows */
  needsBelow: boolean
  /** receipt rows drawn now, and how many the plan's quests list */
  rows: number
  toggle: string
}

function factionBody(page: Page): Promise<FactionBody> {
  return page.evaluate(() => {
    // no named inner functions here: the test bundler wraps them in a helper the page does not have
    const IN = '[data-testid="quest-faction-fold"] [data-testid="quest-factions-body"] '
    const label = document.querySelector(IN + '[data-testid="quest-faction-needs-label"]')
    const rows = [...document.querySelectorAll(IN + '[data-testid="quests-receipt"] > span:first-child')]
    const top = label === null ? -1 : label.getBoundingClientRect().top
    return {
      unmet: document.querySelectorAll(IN + '[data-testid="quests-gate"][data-met="false"]').length,
      needsBelow: label !== null && rows.every((r) => r.getBoundingClientRect().bottom <= top + 1),
      rows: rows.length,
      toggle: document.querySelector(IN + '[data-testid="quests-receipt-all"]')?.textContent ?? ''
    }
  })
}

/** Opened: the quest page's panel (owner, 2026-12-05: "i thought the quest one was better"): the receipt rows,
 *  then "Needs" a need per line (the unmet ones the folded header showed among them); a long list "Show all N". */
async function checkFactionBody(page: Page, unmet: number): Promise<void> {
  const b = await factionBody(page)
  check('the opened Factions panel lists the receipt rows, then the needs one per line, the unmet ones among them', b.unmet === unmet && b.needsBelow && b.rows > 0, JSON.stringify(b))
  if (b.toggle === '') {
    check(`a short receipt (at most ${String(QUEST_RECEIPT_TOP)}) is drawn whole`, b.rows <= QUEST_RECEIPT_TOP, JSON.stringify(b))
    return
  }
  check(`a long receipt shows the first ${String(QUEST_RECEIPT_TOP)}, then "Show all N"`, b.rows === QUEST_RECEIPT_TOP && /^Show all \d+$/.test(b.toggle), JSON.stringify(b))
  await page.click('[data-testid="quests-receipt-all"]')
  const all = await settle(() => factionBody(page), (x) => x.rows > QUEST_RECEIPT_TOP, { timeoutMs: 5_000 })
  check('"Show all" draws every row', all.toggle === 'Show fewer' && `Show all ${String(all.rows)}` === b.toggle, JSON.stringify(all))
}

async function checkKept(page: Page): Promise<void> {
  await page.reload()
  await page.waitForSelector('[data-testid="nav-quests"]', { timeout: 60_000 })
  await page.click('[data-testid="nav-quests"]')
  await page.waitForSelector('[data-testid="quests-view"]', { timeout: 60_000 })
  await toPlan(page)
  const kept = [await foldOpen(page, ORDER), await foldOpen(page, FACTIONS)]
  check('each fold is remembered across a reload', kept.every((f) => f === 'true'), kept.join(','))
  for (const t of [ORDER, FACTIONS]) await page.click(`[data-testid="${t}-toggle"]`)
}

/** At the default size: the first screen, the row on the graph, the folds, the reload. */
async function tidyChecks(page: Page): Promise<void> {
  // the page's viewport, not the window: after the spec's 1600x1400 for pictures, the hidden window took
  // a new size (its bounds read 1280x860) but its page kept 1600x1400. Run last in the spec for this.
  await page.setViewportSize(DEFAULT_SIZE)
  const want = `${String(DEFAULT_SIZE.width)}x${String(DEFAULT_SIZE.height)}`
  const size = await settle(() => page.evaluate(() => `${String(window.innerWidth)}x${String(window.innerHeight)}`), (v) => v === want, { timeoutMs: 10_000 })
  if (!check('the page is at the default window size for the measure', size === want, size)) return
  await toPlan(page)
  await page.mouse.move(0, 0)
  await new Promise((r) => setTimeout(r, 500))
  const m = await measure(page)
  note(`plan tidy: ${JSON.stringify(m)}; above the Next cards ${m === null ? '?' : String(m.tileTop - m.pageTop)} px of the plan page`)
  await shoot(page, 'plan-tidy-default')
  check('the Next / Then cards start within the first screen at the default window size', m !== null && m.tileBottom <= m.innerHeight, JSON.stringify(m))
  await checkBar(page, 'Plan page')
  await checkFolds(page)
  await checkKept(page)
  if (await openQuest(page, QUEST)) {
    await settle(() => page.evaluate((s) => document.querySelectorAll(s).length, NODE), (n) => n > 0, { timeoutMs: 15_000 })
    await checkBar(page, 'quest page')
  }
}

export async function stepPlanTidy(page: Page): Promise<void> {
  const ok = [await setPlanned(page, QUEST, true)]
  try {
    for (const q of EXTRA) ok.push(await setPlanned(page, q, true))
    if (check('three quests are planned (SoulFire, The Fiery Avenger, The Torrid Corruptor)', ok.every(Boolean), ok.join(','))) await tidyChecks(page)
  } finally {
    // back to SoulFire alone for the steps after this one, whatever happened above
    for (const q of EXTRA) await setPlanned(page, q, false)
  }
}
