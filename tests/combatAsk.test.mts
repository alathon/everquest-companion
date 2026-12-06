// ============================================================================
// combatAsk.test.mts — a combat snapshot caller that draws no processing log gets no lines
// (resource diet 2026-12-05, shared/combatAsk.ts).
// ============================================================================

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { ClassifiedLine, CombatSnapshot } from '../src/shared/combat'
import { withAskedLines } from '../src/shared/combatAsk'

const line = (text: string): ClassifiedLine => ({ ts: 1, cat: 'melee', role: 'you', text })

function snap(recent: ClassifiedLine[]): CombatSnapshot {
  return { selectedId: 'live', selected: null, segments: [], inCombat: true, recent, hydrating: false } as unknown as CombatSnapshot
}

test('THE LINES STAY HOME: recent:false answers the same snapshot with an empty list', () => {
  const s = snap([line('You slash a rat for 5 points of damage.')])
  const out = withAskedLines(s, { recent: false, maxSegments: 30 })
  assert.deepEqual(out.recent, [])
  assert.equal(out.inCombat, true)
  assert.equal(out.selectedId, 'live')
  // The shared engine answer is never changed in place: the next caller may want the lines.
  assert.equal(s.recent.length, 1)
})

test('…every other caller gets the very object, lines and all', () => {
  const s = snap([line('a')])
  assert.equal(withAskedLines(s, {}), s)
  assert.equal(withAskedLines(s, { recent: true }), s)
  const empty = snap([])
  assert.equal(withAskedLines(empty, { recent: false }), empty)
})

test('the meters, the stat line, the Overview and the Pets tab ask without lines; the Combat tab keeps them', () => {
  const read = (p: string): string => readFileSync(new URL(`../src/renderer/src/${p}`, import.meta.url), 'utf8')
  for (const p of ['overlay/useOverlayCombat.ts', 'features/overview/useOverviewCombat.ts', 'features/pets/usePets.ts']) {
    assert.match(read(p), /getCombatSnapshot\(\{[^}]*recent: false/, p)
  }
  assert.doesNotMatch(read('features/combat/useCombat.ts'), /recent: false/)
})
