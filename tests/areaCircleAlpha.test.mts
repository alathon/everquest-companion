// AreaCircle's local `alpha` (efficiency review, 2026-12-03): the Map pins overlay no longer pulls
// MUI and emotion in for one function, so the local copy must give MUI's answer for the hex tones
// the callers pass (the theme's info tone, the overlay's #29b6f6).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { alpha as muiAlpha } from '@mui/material/styles'
import { alpha } from '../src/renderer/src/features/maps/AreaCircle.tsx'

test('a hex tone at an opacity is MUI alpha() exactly', () => {
  for (const tone of ['#29b6f6', '#0288d1', '#FFF', '#000000', '#e8b45f'])
    for (const a of [0.16, 0.7, 0.92]) assert.equal(alpha(tone, a), muiAlpha(tone, a), `${tone} @ ${String(a)}`)
})

test('any other CSS colour is left to the browser to mix', () => {
  assert.equal(alpha('rgb(1, 2, 3)', 0.5), 'color-mix(in srgb, rgb(1, 2, 3) 50%, transparent)')
})
