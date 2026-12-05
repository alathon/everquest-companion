// buffUnknownSourceSteps — UNKNOWN SOURCE, IN THE REAL APP (fork PR #23).
//
// Its own module for the reason the other buff step modules are: the spec that uses it is at the
// factoring ceiling, and this is a narrative of its own.
//
// The rule is pinned in engine/crates/fold/tests/potion_buffs.rs and the preference's normalizer in
// tests/buffTrustUnknownSource.test.mts. What only the running app can show is the WIRING: a landing
// on you with no cast line, appended to the live log, reaches the buffs window and the Buffs tab as
// `Unknown source`; the Buffs tab's switch travels to main, into the stored preference and the
// engine's `buffTrust.define`, and the very next such landing is refused; switched back on, the next
// one draws again. A row already drawn stays where it is (it runs out; no drop notice).
//
// The run ends with the switch back ON, the shipped default, so nothing downstream inherits it.
//
// WAIT FOR THE CONDITION, NEVER FOR THE CLOCK (wave E3): every read goes through settle /
// settleStable, and the ABSENCE claims use settleStable.

import type { Page } from 'playwright-core'
import { check, countOf, settle, settleStable } from './appHarness.mjs'
import type { FixtureLog } from './logFixture.mjs'

const SWITCH = '[data-testid="buffs-unknown-source"]'
const UNKNOWN = 'Unknown source'
/** Two self landings that each name exactly one beneficial spell in the catalog. */
const LAVA = { spell: 'Shield of Lava', landing: 'You are enveloped by lava.' }
const STRENGTH = { spell: 'Strength', landing: 'You feel strong.' }

/** `spell -> caster chip` for every row the buffs window draws; an empty chip is your own. */
function casters(overlay: Page): Promise<Record<string, string>> {
  return overlay.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('[data-testid="buff-timer-row"]')].map((el) => [
        el.getAttribute('data-spell') ?? '',
        (el.querySelector('[data-testid="buff-timer-caster"]')?.textContent ?? '').trim()
      ])
    )
  )
}

function dropNotices(overlay: Page): Promise<string[]> {
  return overlay.evaluate(() =>
    [...document.querySelectorAll('[data-testid="buff-timer-drop"]')].map((e) => e.textContent?.trim() ?? '')
  )
}

/** The switch as drawn, and the preference as main stored it. */
async function switchState(page: Page): Promise<{ drawn: boolean; stored: boolean }> {
  interface TrustBridge {
    getBuffTrust: () => Promise<{ unknownSource: boolean }>
  }
  const drawn = await page.evaluate(
    (sel) => document.querySelector(sel)?.getAttribute('data-on') === 'true',
    SWITCH
  )
  const stored = await page.evaluate(() =>
    (window as unknown as { eq: TrustBridge }).eq.getBuffTrust().then((p) => p.unknownSource)
  )
  return { drawn, stored }
}

/**
 * THE WHOLE FEATURE, in the order a player meets it. `page` is the main window (the Buffs tab is
 * open after the allow-list step), `overlay` the BUFFS timer window.
 */
export async function stepUnknownSource(page: Page, overlay: Page, log: FixtureLog): Promise<void> {
  await page.click('[data-testid="nav-buffs"]', { timeout: 15_000 })
  const mounted = await settle(() => countOf(page, SWITCH), (n) => n === 1, { timeoutMs: 20_000 })
  if (!check('the Buffs tab carries the unknown-source switch', mounted === 1)) return
  const fresh = await switchState(page)
  check('…and it is ON, drawn and stored, on an install that never touched it', fresh.drawn && fresh.stored, JSON.stringify(fresh))

  // ---- 1. ON: a landing with no cast line draws as Unknown source, in both places -----------
  log.appendAt(new Date(), LAVA.landing)
  const on = await settle(() => casters(overlay), (c) => c[LAVA.spell] === UNKNOWN, { timeoutMs: 30_000 })
  check(
    `a ${LAVA.spell} landing with no cast line reaches the buffs window as ${UNKNOWN}`,
    on[LAVA.spell] === UNKNOWN,
    JSON.stringify(on)
  )
  const card = await settle(
    () => page.evaluate(() => [...document.querySelectorAll('[data-testid="active-buff-caster"]')].map((e) => e.textContent?.trim())),
    (t) => t.includes(UNKNOWN),
    { timeoutMs: 20_000 }
  )
  check(`…and the Buffs tab card says ${UNKNOWN} too`, card.includes(UNKNOWN), JSON.stringify(card))
  const noticesBefore = await dropNotices(overlay)

  // ---- 2. OFF: stored, sent to the engine, the next landing refused, the drawn row kept -------
  await page.click(SWITCH, { timeout: 15_000 })
  const off = await settle(() => switchState(page), (s) => !s.drawn && !s.stored, { timeoutMs: 15_000 })
  check('turning it OFF stores false', !off.drawn && !off.stored, JSON.stringify(off))
  log.appendAt(new Date(), STRENGTH.landing)
  const refused = await settleStable(() => casters(overlay), { timeoutMs: 10_000 })
  check(`…and the next landing with no cast line (${STRENGTH.spell}) draws nothing`, !(STRENGTH.spell in refused), JSON.stringify(refused))
  check(`…while the ${LAVA.spell} row already drawn stays, to run out`, refused[LAVA.spell] === UNKNOWN, JSON.stringify(refused))
  const noticesAfter = await settleStable(() => dropNotices(overlay), { timeoutMs: 5_000 })
  check(
    '…and no drop notice: a switch the player pressed is not a buff dropping',
    noticesAfter.every((t) => noticesBefore.includes(t)),
    JSON.stringify(noticesAfter)
  )

  // ---- 3. ON AGAIN: the next landing draws, and the shipped default is back -----------------
  await page.click(SWITCH, { timeout: 15_000 })
  const back = await settle(() => switchState(page), (s) => s.drawn && s.stored, { timeoutMs: 15_000 })
  check('turning it back ON stores true', back.drawn && back.stored, JSON.stringify(back))
  log.appendAt(new Date(), STRENGTH.landing)
  const again = await settle(() => casters(overlay), (c) => c[STRENGTH.spell] === UNKNOWN, { timeoutMs: 30_000 })
  check(`…and the next ${STRENGTH.spell} landing draws as ${UNKNOWN}`, again[STRENGTH.spell] === UNKNOWN, JSON.stringify(again))
}
