/** Exercise the real inventory reader, Spells route, filters and clipboard IPC. */
import assert from 'node:assert/strict'
import { buildIfStale } from './appHarness.mjs'
import { mainWindow } from './appWindow.mjs'
import { launchOnFixture, writeInventoryItems } from './logFixture.mjs'
import { settle } from './settle.mjs'

async function main(): Promise<void> {
  buildIfStale()
  const { app, close, log } = await launchOnFixture('e2e-planner.log')
  // Reuse the harness's supported inventory format; only the item names are test inputs.
  writeInventoryItems(log.installDir, ['Spell: Gate', 'Spell: Minor Healing', 'Spell: Gate', 'Song: Selo’s Accelerando'])
  let clipboardSaved = false
  try {
    await app.evaluate(async ({ app: electronApp, clipboard, ClipboardItem }) => {
      await electronApp.whenReady()
      const state = globalThis as typeof globalThis & { spellCopytextClipboard?: Electron.ClipboardItem[] }
      const items = await clipboard.read()
      state.spellCopytextClipboard = await Promise.all(items.filter((item) => item.types.length > 0).map(async (item) => {
        const entries = await Promise.all(item.types.map(async (type) => [type, await item.getType(type)] as const))
        return new ClipboardItem(Object.fromEntries(entries))
      }))
    })
    clipboardSaved = true
    const page = await mainWindow(app)
    await page.locator('[data-testid="nav-spells"]').click({ timeout: 60_000 })
    await page.locator('[data-testid="tab-spellCopytext"]').click()
    const rows = page.locator('[data-testid="spell-copytext-row"]')
    await settle(() => rows.count(), (count) => count === 2)
    assert.equal(await rows.count(), 2)
    assert.match(await rows.first().innerText(), /Gate/)
    assert.match(await rows.first().innerText(), /2 carried/)
    await page.locator('[data-testid="spell-copytext-copy"]').click()
    const copied = await settle(() => app.evaluate(({ clipboard }) => clipboard.readText()), (text) => text === 'Gate, Minor Healing')
    assert.equal(copied, 'Gate, Minor Healing')
    await page.locator('[data-testid="spell-copytext-class"] [role="combobox"]').click()
    await page.getByRole('option', { name: 'Cleric', exact: true }).click()
    await settle(() => rows.count(), (count) => count === 2)
    await page.locator('[data-testid="spell-copytext-max"] input').fill('1')
    await settle(() => rows.count(), (count) => count === 1)
    assert.match(await rows.innerText(), /Minor Healing/)
    await page.locator('[data-testid="spell-copytext-copy"]').click()
    assert.equal(await settle(() => app.evaluate(({ clipboard }) => clipboard.readText()), (text) => text === 'Minor Healing'), 'Minor Healing')
    await page.locator('[data-testid="spell-copytext-min"] input').fill('2')
    assert.equal(await settle(() => page.locator('[data-testid="spell-copytext-copy"]').isDisabled(), (disabled) => disabled), true)
  } finally {
    try {
      if (clipboardSaved) {
        await app.evaluate(async ({ clipboard }) => {
          const state = globalThis as typeof globalThis & { spellCopytextClipboard?: Electron.ClipboardItem[] }
          if (state.spellCopytextClipboard !== undefined) {
            if (state.spellCopytextClipboard.length === 0) clipboard.clear()
            else await clipboard.write(state.spellCopytextClipboard)
            delete state.spellCopytextClipboard
          }
        })
      }
    } finally {
      await close()
    }
  }
}

main().catch((error: unknown) => { console.error(error); process.exitCode = 1 })
