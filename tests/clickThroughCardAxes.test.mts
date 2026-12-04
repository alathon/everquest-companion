// THE CLICK-THROUGH ITEM CARD'S POPPER (2026-11-27 audit, dup-ui-a-1; reworked 2026-12-03).
//
// A click-through item card (lib/KnownItemTooltip.tsx, `clickThrough`) opens `bottom-start`. For a
// top/bottom placement Popper's `mainAxis` is the HORIZONTAL one (`getMainAxisFromPlacement` gives
// 'x'): the gear compare card measured that (JOS-344), and the item card once had the pair inverted.
//
// Until 2026-12-03 the mode switched `flip` off and `altAxis` off, so a card could never move up and a
// card on the last rows of a list was cut off by the window's bottom. The owner's standing rule of that
// day ("popup's should not be allowed to go off the screen, they should go up or at least be bound by
// the screen") replaced that: the mode now takes the app's shared popup modifiers (lib/popupBounds.ts),
// which flip above and slide on both axes. tests/popupBounds.test.mts pins those modifiers' options;
// this file pins that the click-through mode IS that list and that neither card writes its own.
//
// The card modules import through the renderer's `@shared` alias, which the test runner does not
// resolve, so the wiring is read from the source the way other renderer pins in this folder are.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const src = (rel: string): string => readFileSync(join(import.meta.dirname, '../src/renderer/src', rel), 'utf8')

/** Every `preventOverflow` options object written in a file. */
function preventOverflowOptions(text: string): string[] {
  return [...text.matchAll(/name:\s*'preventOverflow'[^}]*\}/g)].map((m) => m[0])
}

test('the click-through mode takes the shared popup modifiers and switches nothing off', () => {
  const mode = src('lib/clickThroughHover.ts')
  assert.match(mode, /import \{ POPUP_MODIFIERS \} from '\.\/popupBounds'/)
  assert.match(mode, /export const CLICK_THROUGH_MODIFIERS = POPUP_MODIFIERS\b/)
  assert.match(mode, /modifiers: CLICK_THROUGH_MODIFIERS/)
  assert.deepEqual(preventOverflowOptions(mode), [], 'the mode writes no preventOverflow options of its own')
  assert.doesNotMatch(mode, /name: 'flip'/, 'the mode writes no flip of its own')
})

test('both click-through cards take the shared mode and write no modifiers of their own', () => {
  for (const rel of ['features/gear/GearCompareCard.tsx', 'lib/KnownItemTooltip.tsx']) {
    const text = src(rel)
    assert.deepEqual(preventOverflowOptions(text), [], rel)
    assert.doesNotMatch(text, /name: 'flip'/, rel)
    assert.match(text, /import \{ CLICK_THROUGH_POPPER, useCloseOnPointerDown \} from '[./]+(lib\/)?clickThroughHover'/, rel)
  }
})
