// A step of tests/e2e/quests.e2e.mts (owner, 2026-12-05: "why does my kill not register in the quest for
// lord?"; then "it should show i looted stuff from the corpse.. only way i can do that is if i was in the
// group that killed the guy"). WIRING ONLY: the real engine's loot row and credited kill reach a quest's
// kill step. The owner's own lines (tests/fixtures/quest-kill-credit.log, scrubbed): loot from Lord
// Grimrot's corpse ticks "Kill Lord Grimrot" at once; a bound pet's killing blow on Inte Akera ticks
// that kill once the progression read comes round (useQuestEvidence.ts, at most 15 s). The rules are
// tests/questsKillEvidence.test.mts; the engine rows engine/crates/fold/tests/quest_kill_credit.rs.

import type { Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'
import type { FixtureLog } from './logFixture.mjs'
import { NODE, nodeSel, openQuest } from './questsSteps.mjs'

const TORRID = 'The Torrid Corruptor'
const CORPSE_LOOT = ["--You have looted a Burning Soul of the Pestilent from Lord Grimrot's corpse.--", "--You have looted a Pestilence Scythe +1 from Lord Grimrot's corpse.--"]
/** Inte Akera's kill step, keyed by the soul it yields. */
const INTE_KEY = 'i:burning soul of the virtuous'
const PET_KILL = ["Garer told you, 'Attacking Inte Akera Master.'", 'Inte Akera has been slain by Garer!']

const stateOf = (page: Page, key: string): Promise<string | null> => page.evaluate((s) => document.querySelector(s)?.getAttribute('data-state') ?? null, nodeSel(key))

/** The key of the kill node naming this NPC, or null. */
const killKey = (page: Page, npc: string): Promise<string | null> =>
  page.evaluate(
    ([sel, name]) => [...document.querySelectorAll(`${sel}[data-kind="kill"]`)].find((e) => (e.textContent ?? '').includes(name))?.getAttribute('data-key') ?? null,
    [NODE, npc] as const
  )

/** Open the node's panel and read its "From your log" line. */
async function logLine(page: Page, key: string): Promise<string> {
  await page.click(nodeSel(key))
  await page.waitForSelector('[data-testid="quest-node-panel"]', { timeout: 10_000 })
  const text = await settle(() => page.evaluate(() => document.querySelector('[data-testid="quest-node-log"]')?.textContent ?? ''), (t) => t !== '', { timeoutMs: 10_000 })
  await page.keyboard.press('Escape')
  return text
}

export async function stepKillEvidence(page: Page, log: FixtureLog): Promise<void> {
  if (!check('The Torrid Corruptor opens for the kill steps', await openQuest(page, TORRID))) return
  const grimrot = await settle(() => killKey(page, 'Lord Grimrot'), (k) => k !== null, { timeoutMs: 15_000 })
  if (!check('the quest draws its Kill Lord Grimrot step', grimrot !== null)) return
  const before = await stateOf(page, grimrot)
  log.append(...CORPSE_LOOT)
  const after = await settle(() => stateOf(page, grimrot), (s) => s === 'done', { timeoutMs: 30_000 })
  check("loot from Lord Grimrot's corpse marks the kill step done", before !== 'done' && after === 'done', `${String(before)} -> ${String(after)}`)
  if (after === 'done') {
    const said = await logLine(page, grimrot)
    check('its From your log says the corpse was looted', said.includes("from Lord Grimrot's corpse"), said)
  }
  const inteBefore = await stateOf(page, INTE_KEY)
  log.append(...PET_KILL)
  const inte = await settle(() => stateOf(page, INTE_KEY), (s) => s === 'done', { timeoutMs: 45_000 })
  check("a bound pet's killing blow marks Inte Akera's kill step done", inteBefore !== 'done' && inte === 'done', `${String(inteBefore)} -> ${String(inte)}`)
  if (inte === 'done') {
    const said = await logLine(page, INTE_KEY)
    check('its From your log says your pet killed it', said.includes('Killed by your pet'), said)
  }
}
