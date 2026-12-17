/** Spells to share (PR #35 and the owner's expansion, 2026-12-16): the real inventory reader, the message for each channel and
 *  form, and another player's offer in the live log reaching the Event log, then the alert once it is turned on. The Copy
 *  button is not pressed: it writes the PC's own clipboard, and a spec runs while its owner works. */
import assert from 'node:assert/strict'
import type { Page } from 'playwright'
import { buildIfStale } from './appHarness.mjs'
import { mainWindow } from './appWindow.mjs'
import { launchOnFixture, writeInventoryItems } from './logFixture.mjs'
import { settle } from './settle.mjs'

const message = (page: Page): Promise<string[]> => page.locator('[data-testid="spell-offer-line"]').allInnerTexts()
const logged = (page: Page): Promise<string[]> =>
  page.evaluate(() => ((JSON.parse(localStorage.getItem('eq.questItemLog') ?? '{}') as { entries?: { signal: string; line: string }[] }).entries ?? []).filter((e) => e.signal === 'spellOffer').map((e) => e.line))

async function main(): Promise<void> {
  buildIfStale()
  const { app, close, log } = await launchOnFixture('e2e-planner.log')
  writeInventoryItems(log.installDir, ['Spell: Gate', 'Spell: Minor Healing', 'Spell: Gate', 'Song: Selo’s Accelerando'])
  try {
    const page = await mainWindow(app)
    await page.locator('[data-testid="nav-spells"]').click({ timeout: 60_000 })
    await page.locator('[data-testid="tab-spellCopytext"]').click()
    const rows = page.locator('[data-testid="spell-copytext-row"]')
    assert.equal(await settle(() => rows.count(), (n) => n === 2, { timeoutMs: 15_000 }), 2, 'two spells, the song left out')
    assert.match(await rows.first().innerText(), /Gate[\s\S]*2 carried/)
    assert.deepEqual(await message(page), ['/guild Spells available: Gate, Minor Healing'])
    await page.locator('[data-testid="spell-offer-channel-text"]').click()
    assert.deepEqual(await settle(() => message(page), (m) => m[0]?.startsWith('Spells') === true), ['Spells available: Gate, Minor Healing'])
    await rows.first().click()
    assert.deepEqual(await settle(() => message(page), (m) => m[0]?.includes('Gate') === false), ['Spells available: Minor Healing'], 'an unticked spell leaves the message')
    await page.locator('[data-testid="spell-copytext-max"] input').fill('1')
    assert.equal(await settle(() => rows.count(), (n) => n === 1), 1, 'the level range narrows the list')

    // The filter outlives a tab switch, and the one Clear filters button empties it.
    await page.locator('[data-testid="tab-spells"]').click()
    await page.locator('[data-testid="tab-spellCopytext"]').click()
    assert.equal(await settle(() => rows.count(), (n) => n === 1, { timeoutMs: 10_000 }), 1, 'the level filter is kept')
    await page.locator('[data-testid="spellCopytext-clear-filters"]').click()
    assert.equal(await settle(() => rows.count(), (n) => n === 2, { timeoutMs: 10_000 }), 2, 'Clear filters empties it')

    // Another player's offer, live. Gate is held, so only the other one is news.
    const alertBox = page.locator('[data-testid="spell-wants-alert"]')
    assert.equal(await settle(() => alertBox.isEnabled(), (on) => on, { timeoutMs: 10_000 }), true)
    assert.equal(await alertBox.isChecked(), false, 'the alert ships off')
    log.append("Genektik tells the guild, 'Spells available: Gate, Torpor, Not A Real Spell'")
    const first = await settle(() => logged(page), (l) => l.length > 0, { timeoutMs: 20_000 })
    assert.deepEqual(first, ['Genektik has Spell: Torpor (SHM 60) that you want (guild)'])
    log.append("Genektik tells General:1, 'Spells available: Gate, Torpor'")
    log.append("Xarann says, 'Spells available: Malo'")
    const second = await settle(() => logged(page), (l) => l.length > 1, { timeoutMs: 20_000 })
    assert.equal(second.length, 2, `the repeat is no news: ${second.join(' | ')}`)
    assert.match(second[1], /^Xarann has Spell: Malo \(.+\) that you want \(say\)$/)

    await alertBox.click()
    await settle(() => page.evaluate(async () => (await (window as unknown as { eq: { listAlerts: () => Promise<{ id: string; enabled: boolean }[]> } }).eq.listAlerts()).some((a) => a.id === 'spell-offer' && a.enabled)), (on) => on, { timeoutMs: 10_000 })
    log.append("Xarann shouts, 'Spells available: Avatar'")
    const fired = await settle(
      () => page.evaluate(async () => JSON.stringify(await (window as unknown as { eq: { getAppFires: () => Promise<unknown> } }).eq.getAppFires())),
      (f) => f.includes('spell-offer'),
      { timeoutMs: 20_000 }
    )
    assert.ok(fired.includes('spell-offer') && fired.includes('Avatar'), fired)
    console.log('e2e: all checks passed')
  } finally {
    await close()
  }
}

main().catch((error: unknown) => { console.error(error); process.exitCode = 1 })
