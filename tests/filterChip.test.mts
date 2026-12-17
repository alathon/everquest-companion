// The app's one filter chip (components/FilterChip.tsx, owner 2026-12-16: "we need to conform, some pages have buttons
// for filters, some have toggles"): pressed and filled when on, its count after the label, a reason when it cannot be used;
// and no filter switch comes back outside the settings screens.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { withReactGlobal } from './reactGlobal.mts'
import { FilterChip, type FilterChipProps } from '../src/renderer/src/components/FilterChip'

const draw = (p: Partial<FilterChipProps>): string => renderToStaticMarkup(createElement(FilterChip, { label: 'Show done', on: false, onChange: () => undefined, testId: 'c', ...p }))

test('on is pressed and filled, off is neither', (t) => {
  withReactGlobal(t)
  assert.match(draw({ on: true }), /aria-pressed="true"/)
  assert.match(draw({ on: true }), /MuiChip-filled/)
  assert.match(draw({}), /aria-pressed="false"/)
  assert.match(draw({}), /MuiChip-outlined/)
})

test('the count follows the label, and a chip that cannot be used says why around it', (t) => {
  withReactGlobal(t)
  assert.match(draw({ count: 1234 }), /Show done \(1,234\)/)
  assert.match(draw({ disabled: true, title: 'No zone yet' }), /<span[^>]* title="No zone yet"/)
})

// A Switch is for a setting (AGENTS.md "UI conventions", WHICH CONTROL). Each file here draws one; a new one is either a
// setting, and joins the list with its reason, or a filter, and is a FilterChip.
const ALLOWED = new Map([
  ['components/ExportsMenu.tsx', 'the export reminder on or off'],
  ['features/aa/AaUnspentLine.tsx', 'the cap warning on or off'],
  ['features/alerts/AlertList.tsx', 'an alert on or off'],
  ['features/alerts/AlertsToolbar.tsx', 'mute, always play all'],
  ['features/alerts/BannerBlock.tsx', 'an alert\'s banner'],
  ['features/alerts/SpeechBlock.tsx', 'an alert\'s speech'],
  ['features/bazaar/BazaarWatchPanel.tsx', 'a watch on or off'],
  ['features/buffs/BuffsView.tsx', 'what the timer windows track'],
  ['features/buffs/UnknownSourceSwitch.tsx', 'what the engine tracks'],
  ['features/chat/ChatNoiseDialog.tsx', 'a noise rule on or off'],
  ['features/chat/ChatView.tsx', 'the profanity mask'],
  ['features/overview/BazaarSearchForm.tsx', 'a widget\'s saved settings'],
  ['features/quests/QuestEpicKeepFold.tsx', 'the epic keep warnings'],
  ['features/quests/QuestNodePanel.tsx', 'a step done by hand'],
  // filters and figures left for a follow-up: another branch was in these folders (2026-12-16)
  ['features/gear/BisView.tsx', 'follow-up'],
  ['features/pets/PetsPlan.tsx', 'follow-up'],
  ['features/pets/PetsStorage.tsx', 'follow-up']
])

function drawsSwitch(dir: string, at = ''): string[] {
  return readdirSync(join(dir, at)).flatMap((f) => {
    const rel = at === '' ? f : `${at}/${f}`
    if (statSync(join(dir, rel)).isDirectory()) return rel === 'features/preferences' ? [] : drawsSwitch(dir, rel)
    return f.endsWith('.tsx') && readFileSync(join(dir, rel), 'utf8').includes('<Switch') ? [rel] : []
  })
}

test('no list filter is a switch', () => {
  assert.deepEqual(drawsSwitch('src/renderer/src').sort(), [...ALLOWED.keys()].sort())
})
