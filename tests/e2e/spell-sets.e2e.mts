/**
 * SPELL SETS ON SCREEN (fork #13): Spells > Spell sets, the Suggested pane, the Saved Set Workbench with
 * the app's copies, the workbench's staged edits and "Send to game" (beta), "Restore this copy", and the
 * Spell set (beta) overlay — one launch against a staged install that holds a character file with
 * a `[SpellLoadouts]` section and an invented `spells_us.txt` (spellSetsFixture.mts).
 *
 *   1. Spells > Spell sets mounts with its three panes; the reference is on its own Spell lines pane.
 *   2. The Suggested set: a cleric's chips are Buffs / Permanent / Heals / Combat in that order, no Pet;
 *      Buffs, Heals and Combat each reach a list; the Undead box changes
 *      Cleric 50's combat list; Show ranks sits beside Copy as text and stores the shared setting;
 *      the save box (name prefilled, Save as new set, Overwrite) and the closest saved set's difference
 *      (Gamma Heals against the Heals list: what would go, come in, or be upgraded);
 *      what the Loadout tab had (folded in 2026-11-30): the totals panel and stacking line beside
 *      Buffs, the group strip, Simulate upgrade, a Combat gem's figures.
 *   3. Saved Set Workbench: the file's sets listed, the first set's gems with names, the bar, the
 *      palette; a palette spell (usable and greyed) opens the spell card, no native title; a click on
 *      a filled gem's name picks the gem; the Save Set line; Copies: Back up sets lists a copy.
 *   4. The workbench (no Edit sets step): rename, click a gem then a palette spell (it lands, the pick
 *      moves on, Undo takes it back), delete a set in the middle, New set from it on Suggested Heals,
 *      Send to game and confirm; the file on disk read back by this spec (slots 1..n, names, CRLF,
 *      the long game-written name kept, the other sections unchanged).
 *   5. Copies > Restore this copy on the first copy: the file is the original again.
 *   6. The Spell set overlay opens and its footer's Rank button is the tab's Show ranks setting.
 *   7. The Buffs tab's pointer chip (header row) opens Spells > Spell sets on the Suggested pane with Buffs picked.
 *
 * THE GAME CHECK IS REAL: the send and the restore ask main's own process scan (macros/gameRunning.ts)
 * whether EverQuest runs; there is no test seam. With the game open on this PC they refuse, and
 * steps 4 and 5 fail saying "refused" — run the spec with the game closed.
 *
 * Wiring only; the values are unit-tested (spellSetsSteps.mts header). Pictures go to
 * EQ_E2E_SHOT_DIR when set, else this run's artifacts folder.
 *
 * Run: `npm run test:e2e -- spell-sets` (Node 24, ELECTRON_RUN_AS_NODE unset).
 */
import type { Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, note, reportRun } from './appHarness.mjs'
import { mainWindow } from './appWindow.mjs'
import { launchOnFixture, stageFixture } from './logFixture.mjs'
import { writeCharacterFile, writeSpellTable } from './spellSetsFixture.mjs'
import { shots, stepBuffsPointer, stepLinesTab, stepSavedSets, stepSuggested } from './spellSetsSteps.mjs'
import { guardFolder, stepEditAndSend, stepOverlay, stepRestore } from './spellSetsWriteSteps.mjs'

/** The Loadout pin the Spell sets tab reads (LoadoutClasses.tsx, the single pin it falls back to). */
const CLASS_PIN_KEY = 'eq.spells.loadout.classes'

async function main(): Promise<void> {
  buildIfStale()
  const staged = stageFixture('e2e-planner.log')
  const charFile = writeCharacterFile(staged.installDir)
  writeSpellTable(staged.installDir)
  console.log(`staged install: ${staged.installDir}`)
  const { app, close } = await launchOnFixture(staged)
  let page: Page | null = null
  const consoleErrors: string[] = []
  try {
    page = await mainWindow(app)
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text())
    })
    page.on('pageerror', (e) => consoleErrors.push(String(e)))
    await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
    await page.evaluate((k) => localStorage.setItem(k, JSON.stringify(['CLR'])), CLASS_PIN_KEY)
    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) if (w.webContents.getURL().includes('index.html')) w.setContentSize(1280, 1000)
    })

    if (await stepLinesTab(app, page)) {
      const heals = await stepSuggested(app, page)
      // The Heals names into the spell table, so Fill can turn them into ids.
      writeSpellTable(staged.installDir, heals)
      const listed = await stepSavedSets(app, page)
      const safe = listed && (await guardFolder(app, page, staged.installDir))
      if (!safe) note('steps 4 and 5 skipped: the sets did not list, or the folder is not the staged one')
      const sent = safe && (await stepEditAndSend(app, page, { installDir: staged.installDir, path: charFile.path }, heals))
      if (sent) await stepRestore(app, page, charFile.path, charFile.bytes)
      await stepOverlay(app, page)
      await stepBuffsPointer(page)
    }
    check('no renderer console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    if (page !== null && failures.length > 0) await dumpArtifacts(page, 'spell-sets-FAIL')
    await close()
    await staged.dispose()
  }
  if (shots.length > 0) console.log(`shots:\n${shots.join('\n')}`)
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error —', err)
  note('the spell-sets spec did not complete')
  process.exitCode = 1
})
