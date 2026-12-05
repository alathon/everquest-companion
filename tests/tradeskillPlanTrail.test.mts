// Make an item's way back (shared/tradeskillPlanMemory.ts `parsePlanTrail`, `pushPlanTrail`): the
// recipe button after a craftable item's name opens that item's plan in place of the one on screen
// (owner, 2026-12-04: "Sometimes I want to go to the tradeskill for an item, not to the item page"),
// and Back returns to the plan it left as it stood. The renderer keeps the list in sessionStorage
// (features/tradeskills/plannerMemory.ts); what it reads back is parsed here, so a bad store
// degrades to fewer steps or none and never errors.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_PLAN_TRAIL, NO_PLAN, parsePlanTrail, pushPlanTrail, withCount, withExpanded, withItem } from '../src/shared/tradeskillPlanMemory'

test("the recipe button's way back keeps each plan as it stood, newest last, and reads back only what it wrote", () => {
  const quiver = withExpanded(withCount(withItem(NO_PLAN, 'fleeting quiver', 'fleeting quiver#0'), 3), 'aviak egg oil', true)
  const oil = withItem(quiver, 'aviak egg oil', 'aviak egg oil#0')
  const trail = pushPlanTrail(pushPlanTrail([], { plan: quiver, name: 'Fleeting Quiver', top: 420 }), { plan: oil, name: 'Aviak Egg Oil', top: 0 })
  assert.deepEqual(
    trail.map((e) => [e.name, e.plan.item, e.top]),
    [
      ['Fleeting Quiver', 'fleeting quiver', 420],
      ['Aviak Egg Oil', 'aviak egg oil', 0]
    ]
  )
  // The plan comes back whole: its recipe, count and unfolded materials.
  assert.deepEqual(parsePlanTrail(JSON.stringify(trail)), trail)
  assert.deepEqual(parsePlanTrail(JSON.stringify(trail))[0]?.plan, { item: 'fleeting quiver', recipe: 'fleeting quiver#0', count: 3, expanded: ['aviak egg oil'] })
  // Unreadable stores are no trail; an unreadable step is dropped, the rest kept.
  assert.deepEqual(parsePlanTrail(null), [])
  assert.deepEqual(parsePlanTrail('not json'), [])
  assert.deepEqual(parsePlanTrail('{"plan":{}}'), [])
  const mixed = [{ plan: { item: 5 }, name: 'x', top: 1 }, { plan: quiver, name: '', top: 1 }, { plan: quiver, name: 'Fleeting Quiver', top: -7 }, 'x']
  assert.deepEqual(parsePlanTrail(JSON.stringify(mixed)), [{ plan: quiver, name: 'Fleeting Quiver', top: 0 }])
  // Capped: the oldest steps go first.
  let long: ReturnType<typeof parsePlanTrail> = []
  for (let i = 0; i < MAX_PLAN_TRAIL + 5; i++) long = pushPlanTrail(long, { plan: withItem(NO_PLAN, `item ${String(i)}`), name: `Item ${String(i)}`, top: i })
  assert.equal(long.length, MAX_PLAN_TRAIL)
  assert.equal(long[0]?.name, 'Item 5')
  assert.equal(long.at(-1)?.name, `Item ${String(MAX_PLAN_TRAIL + 4)}`)
})
