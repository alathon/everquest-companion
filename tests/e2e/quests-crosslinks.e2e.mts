/**
 * Headless Electron integration test for the QUESTS TAB'S DOORS to and from the other tabs (audit
 * docs/community/audits/2026-12-03-new-tabs-cross-links.md; owner, 2026-12-03: "make sure we
 * integrated and cross linked things between these new pages correctly").
 *
 * WIRING ONLY (WORKFLOW.md, "What belongs in e2e"): a faction on a quest page opens the Factions tab on
 * that faction and its Back returns to the same quest; the Start card's Map opens Maps and its Back
 * returns; the NPC panel's Show on map opens the Zone map with the NPC's pin ringed and its Back returns
 * (owner, 2026-12-04: "sure why not"); the NPC panel's "View <name> on wiki" links the giver's page (owner, 2026-12-05); the NPC
 * panel's Open in Mobs opens the mob and its Back returns; a quest chip on a mob page
 * opens the Quests tab on that quest with a Back to Mobs; a quest line in the item card (hovered on a
 * mob page's drop) opens the Quests tab; no renderer console error on the way. Which spelling the
 * Factions search gets and which mob quests count as catalog are unit-tested
 * (tests/questsFactionLink.test.mts, tests/mobQuestCatalog.test.mts).
 *
 * Names come from the committed data: Zimel's Blades (SoulFire), its giver Kalatrina Plossen, and
 * Xicotl, whose wiki page links the quest and who drops its Glowing Sword Hilt.
 *
 * Run: `npm run test:e2e -- quests-crosslinks`.
 */
import { copyFileSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, note, reportRun, settle } from './appHarness.mjs'
import { makeUserData, mainWindow, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture, type FixtureLog } from './logFixture.mjs'
import { hoverAt } from './settle.mjs'
import { QUEST, openQuest } from './questsSteps.mjs'

const MOB = 'Xicotl'
/** a mob the quest catalog itself names (Aegis of Life Quest lists it under Related NPCs) */
const NAMED_MOB = 'Lord Grimrot'
const QUEST_PAGE = `[data-testid="quests-page"][data-page="${QUEST.replace(/"/g, '\\"')}"]`

function appears(page: Page, sel: string, ms = 20_000): Promise<boolean> {
  return page.waitForSelector(sel, { timeout: ms }).then(
    () => true,
    () => false
  )
}

/** Click the first match by the DOM (no pointer travel: the claim is where the click goes). */
async function clickFirst(page: Page, sel: string): Promise<boolean> {
  return page.evaluate((s) => {
    const el = document.querySelector(s) as HTMLElement | null
    el?.click()
    return el !== null
  }, sel)
}

async function backToQuest(page: Page, backSel: string, what: string): Promise<void> {
  if (!check(`${what} shows a Back`, await appears(page, backSel, 15_000))) return
  await page.click(backSel)
  check(`${what}: Back returns to the same quest page`, await appears(page, QUEST_PAGE, 15_000))
}

async function stepFaction(page: Page): Promise<void> {
  if ((await page.getAttribute('[data-testid="quests-factions"]', 'data-open')) !== 'true') await page.click('[data-testid="quests-factions-toggle"]')
  const link = '[data-testid="quests-receipt"] [data-testid="faction-link"] [role="button"]'
  if (!check('a faction on the quest page is a link', await appears(page, link, 10_000))) return
  const name = (await page.textContent(link)) ?? ''
  await page.click(link)
  const search = await settle(
    () => page.evaluate(() => (document.querySelector('input[data-testid="factions-search"]') as HTMLInputElement | null)?.value ?? null),
    (v) => v !== null && v !== '',
    { timeoutMs: 20_000 }
  )
  check('it opens the Factions tab searching that faction', search !== null && search !== '', `${name} -> ${String(search)}`)
  await backToQuest(page, '[data-testid="factions-back"]', 'the Factions tab')
}

async function stepMap(page: Page): Promise<void> {
  const map = await page.evaluate(() => {
    const el = [...document.querySelectorAll('[data-testid="quests-start"] [role="button"]')].find((b) => b.textContent === 'Map') as HTMLElement | undefined
    el?.click()
    return el !== undefined
  })
  if (!check("the Start card offers the zone's Map", map)) return
  await backToQuest(page, '[data-testid="maps-back"]', 'the Maps tab')
}

/** The Start card's giver, in the NPC panel; true once the panel is up. */
async function openGiverPanel(page: Page): Promise<boolean> {
  const giver = await page.evaluate(() => {
    const dd = [...document.querySelectorAll('[data-testid="quests-start"] dt')].find((d) => d.textContent === 'Giver')?.nextElementSibling
    const el = dd?.querySelector('[role="button"]') as HTMLElement | null
    el?.click()
    return el?.textContent ?? null
  })
  return check("the Start card's giver opens the NPC panel", giver !== null && (await appears(page, '[data-testid="quests-panel"]', 10_000)), String(giver))
}

/** The NPC panel's Show on map rings the giver's own pin on the Zone map (unit: tests/zoneLinkOpener.test.mts). */
async function stepNpcMap(page: Page): Promise<void> {
  if (!(await openGiverPanel(page))) return
  const button = '[data-testid="quests-panel"] [data-testid="quests-npc-map"]'
  if (!check('the NPC panel offers Show on map', await appears(page, button, 10_000))) return
  check("…for the giver's own pin", (await page.getAttribute(button, 'data-pin')) === 'npc')
  await page.click(button)
  const back = await settle(() => page.textContent('[data-testid="maps-back"]').catch(() => null), (t) => t !== null, { timeoutMs: 20_000 })
  check('Show on map opens the Maps tab with a Back to Quests', /^back to quests$/i.test(back ?? ''), String(back))
  // The ring needs the zone's map: a machine with no map pack for it shows the zone picker instead.
  if ((await settle(() => countOf(page, '[data-testid="maps-surface"]'), (n) => n === 1, { timeoutMs: 20_000 })) === 1) {
    const ring = await settle(() => countOf(page, '[data-testid="maps-pane-marker"]'), (n) => n === 1, { timeoutMs: 20_000 })
    check("…with the giver's pin ringed", ring === 1)
  } else note("no map is installed for the giver's zone: the ring was not checked")
  await backToQuest(page, '[data-testid="maps-back"]', 'the Maps tab from the NPC panel')
}

async function stepMobs(page: Page): Promise<void> {
  if (!(await openGiverPanel(page))) return
  // "View <name> on wiki" under the doors (owner, 2026-12-05); which page is unit-tested (tests/questsWikiPage.test.mts).
  const wiki = await page.evaluate(() => {
    const a = document.querySelector('[data-testid="quests-panel"] [data-testid="quests-npc-wiki"]')
    return a === null ? null : { text: a.textContent, href: a.getAttribute('href'), target: a.getAttribute('target') }
  })
  check('the NPC panel links the NPC\'s wiki page as "View <name> on wiki"', wiki?.text === 'View Kalatrina Plossen on wiki' && wiki.href === 'https://eqlwiki.com/Kalatrina_Plossen' && wiki.target === '_blank', JSON.stringify(wiki))
  const opened = await page.evaluate(() => {
    const b = [...document.querySelectorAll('[data-testid="quests-panel"] button')].find((x) => x.textContent === 'Open in Mobs') as HTMLElement | undefined
    b?.click()
    return b !== undefined
  })
  if (!check('the NPC panel offers Open in Mobs', opened)) return
  await backToQuest(page, '[data-testid="mobs-back"]', 'the Mobs tab')
}

/** The Mobs tab on one mob's page (from its list: a page left open is closed first). */
async function openMob(page: Page, mob: string): Promise<boolean> {
  await page.click('[data-testid="nav-mobs"]')
  if (!(await appears(page, '[data-testid="mobs-search"]', 5_000))) {
    if ((await page.$('[data-testid="mobs-back"]')) !== null) await page.click('[data-testid="mobs-back"]')
    if (!(await appears(page, '[data-testid="mobs-search"]'))) return false
  }
  await page.fill('[data-testid="mobs-search"]', mob)
  if (!(await appears(page, '[data-testid="mobs-result-row"]'))) return false
  await page.click('[data-testid="mobs-result-row"]')
  return appears(page, 'text=Quests that name it', 20_000)
}

async function stepMobQuestChip(page: Page): Promise<void> {
  if (!check(`the Mobs tab opens ${NAMED_MOB}`, await openMob(page, NAMED_MOB))) return
  const chip = `[data-testid="mob-quest-open"]`
  if (!check(`${NAMED_MOB}'s page draws its quest as a Quests tab door`, await appears(page, chip, 15_000))) return
  await page.click(chip)
  const landed = await appears(page, '[data-testid="quests-page"]', 15_000)
  check("the mob page's quest opens the Quests tab on that quest", landed && (await page.$('[data-testid="quests-missing"]')) === null)
  const back = (await page.textContent('[data-testid="quests-origin-back"]').catch(() => null)) ?? ''
  check('the Quests tab offers Back to Mobs', /Mobs/.test(back), back)
  await page.click('[data-testid="quests-origin-back"]')
  check('Back returns to the mob page', await appears(page, '[data-testid="mob-drop-row"]', 15_000))
}

/** A faction in the NPC panel (Aegis of Life Quest's giver, Capt Linarius, lists two) opens Factions; Back returns (audit A8). */
async function stepNpcFaction(page: Page): Promise<void> {
  const quest = 'Aegis of Life Quest'
  await page.click('[data-testid="nav-quests"]')
  if (!check('the Aegis of Life quest page opens', await openQuest(page, quest))) return
  await page.evaluate(() => {
    const dd = [...document.querySelectorAll('[data-testid="quests-start"] dt')].find((d) => d.textContent === 'Giver')?.nextElementSibling
    ;(dd?.querySelector('[role="button"]') as HTMLElement | null)?.click()
  })
  const link = '[data-testid="quests-panel"] [data-testid="quests-npc-factions"] [data-testid="faction-link"] [role="button"]'
  if (!check("the NPC panel's factions are links", await appears(page, link, 10_000))) return
  await page.click(link)
  check('it opens the Factions tab', await appears(page, 'input[data-testid="factions-search"]', 20_000))
  if (!check('the Factions tab shows a Back', await appears(page, '[data-testid="factions-back"]', 15_000))) return
  await page.click('[data-testid="factions-back"]')
  check('Back returns to the same quest page', await appears(page, `[data-testid="quests-page"][data-page="${quest}"]`, 15_000))
}

async function stepItemCard(page: Page): Promise<void> {
  if (!check(`the Mobs tab opens ${MOB}`, await openMob(page, MOB))) return
  const name = '[data-testid="mob-drop-row"] [role="button"]'
  await hoverAt(page, name, 0.3, 0.5)
  const link = '[data-testid="item-card"] [data-testid="item-card-quest-link"] [role="button"]'
  if (!check("the drop's item card names a catalog quest as a Quests tab door", await appears(page, link, 15_000))) return
  await clickFirst(page, link)
  check("the item card's quest opens the Quests tab on a quest page", await appears(page, '[data-testid="quests-page"]', 15_000))
}

/** The committed faction dump, staged as this character's (quests.e2e.mts does the same). */
function stageFactionDump(log: FixtureLog): void {
  const at = join(log.installDir, 'Primitive_freeport-WAR-Factions.txt')
  copyFileSync(join(import.meta.dirname, '..', 'fixtures', 'Drywrought_oggok-WAR-Factions.txt'), at)
  const now = new Date()
  utimesSync(at, now, now)
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-copy.log')
  stageFactionDump(log)
  const userData = makeUserData()
  try {
    const run = await launchOnFixture(log, { userData })
    try {
      const page = await mainWindow(run.app)
      const errors: string[] = []
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text())
      })
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
      await page.click('[data-testid="nav-quests"]', { timeout: 30_000 })
      await page.waitForSelector('[data-testid="quests-browse"]', { timeout: 60_000 })
      if (!check('a quest page opens', await openQuest(page, QUEST))) throw new Error('no quest page - nothing below can be asserted')
      await stepFaction(page)
      await stepMap(page)
      await stepNpcMap(page)
      await stepMobs(page)
      await stepMobQuestChip(page)
      await stepItemCard(page)
      await stepNpcFaction(page)
      check('no renderer console errors on the way', errors.length === 0, errors.slice(0, 3).join(' | '))
      if (failures.length) await dumpArtifacts(page, 'quests-crosslinks-FAIL')
    } finally {
      await run.close()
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
