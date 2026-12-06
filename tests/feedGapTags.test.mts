// The Event log's Wiki Gaps marks (feedGapTags.ts): the KEEP row a merchant's offer for a gap item
// makes (owner ask, 2026-10-20: "just simply KEEP - Needed on wiki"), and the Done rule over it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hiddenKeep, screenshotLabel } from '../src/renderer/src/overlay/feedGapTags'
import type { FeedEvent } from '../src/shared/types'

const keep: FeedEvent = { id: 'f1', kind: 'keep', ts: 1, title: 'Fungus Spores' }

test('a KEEP row for a gap item not marked Done is shown with the short mark and nothing else', () => {
  const none = new Set<string>()
  assert.equal(screenshotLabel(keep, none), 'KEEP · needed on wiki')
  assert.equal(hiddenKeep(keep, none), false)
  assert.equal(keep.detail, undefined, 'no price, no merchant')
})

test('a KEEP row whose item is marked Done, whatever the case, is hidden; another domain\'s mark does not hide it', () => {
  assert.equal(hiddenKeep(keep, new Set(['item:fungus spores'])), true)
  assert.equal(screenshotLabel(keep, new Set(['item:fungus spores'])), undefined)
  assert.equal(hiddenKeep(keep, new Set(['mob:fungus spores'])), false)
})

test('the other marks keep their rules, and a loot row is never hidden by the KEEP rule', () => {
  const loot: FeedEvent = { id: 'f2', kind: 'loot', ts: 1, title: 'Fungus Spores', unknown: true }
  assert.equal(hiddenKeep(loot, new Set(['item:fungus spores'])), false)
  assert.equal(screenshotLabel(loot, new Set()), 'missing · screenshot it')
  assert.equal(screenshotLabel(loot, new Set(['item:fungus spores'])), undefined)
  const con: FeedEvent = { id: 'f3', kind: 'con', ts: 1, title: 'a froglok', needsImage: true }
  assert.equal(screenshotLabel(con, new Set()), 'no picture · screenshot it')
  assert.equal(screenshotLabel({ id: 'f4', kind: 'loot', ts: 1, title: 'Bone Chips' }, new Set()), undefined, 'not a gap')
})

test('a con the Gaps tab serves "may be a player" says so; a proven NPC is plainly missing; a name marked as a player has no mark (owner, 2026-10-23)', () => {
  const none = new Set<string>()
  const raul: FeedEvent = { id: 'f5', kind: 'con', ts: 1, title: 'Raul', unknown: true, maybePlayer: true }
  assert.equal(screenshotLabel(raul, none), 'missing? · may be a player · screenshot it')
  assert.equal(screenshotLabel({ ...raul, maybePlayer: undefined }, none), 'missing · screenshot it')
  assert.equal(screenshotLabel(raul, none, new Set(['raul'])), undefined, 'the viewer marked Raul a player')
  assert.equal(screenshotLabel(raul, new Set(['mob:raul'])), undefined, 'a Done mark quiets it too')
  const talon: FeedEvent = { id: 'f6', kind: 'loot', ts: 1, title: 'Raul', unknown: true }
  assert.equal(screenshotLabel(talon, none, new Set(['raul'])), 'missing · screenshot it', 'the players list is for mobs only')
})

test("a merchant's con is quiet once its Merchants row is Done (owner, 2026-11-01: Jeim, pictured and marked Done)", () => {
  const jeim: FeedEvent = { id: 'f9', kind: 'con', ts: 1, title: 'Jeim', unknown: true }
  assert.equal(screenshotLabel(jeim, new Set()), 'missing · screenshot it')
  assert.equal(screenshotLabel(jeim, new Set(['merchant:jeim'])), undefined, 'Done on the Merchants row')
  assert.equal(screenshotLabel(jeim, new Set(['mob:jeim'])), undefined, 'Done on the Mobs row, as before')
  assert.equal(screenshotLabel(jeim, new Set(['image:jeim'])), 'missing · screenshot it', "another domain's mark does not count")
  const loot: FeedEvent = { id: 'f10', kind: 'loot', ts: 1, title: 'Jeim', unknown: true }
  assert.equal(screenshotLabel(loot, new Set(['merchant:jeim'])), 'missing · screenshot it', 'an item is not quieted by a merchant mark')
})

test("an item already gone says to keep the next one: sold on loot, or destroyed (owner, 2026-12-05: a destroyed item's row asked for a screenshot)", () => {
  const none = new Set<string>()
  const sold: FeedEvent = { id: 'f11', kind: 'loot', ts: 1, title: 'Glowing Widget', detail: 'auto-sold from a ghoul assassin', unknown: true }
  assert.equal(screenshotLabel(sold, none), 'missing · auto-sold, keep the next one')
  const destroyed: FeedEvent = { id: 'f12', kind: 'loot', ts: 1, title: 'Glowing Widget', detail: 'destroyed', unknown: true }
  assert.equal(screenshotLabel(destroyed, none), 'missing · destroyed, keep the next one')
  assert.equal(screenshotLabel(destroyed, new Set(['item:glowing widget'])), undefined, 'a Done mark quiets it')
  // The engine flags only what the Gaps tab lists (gaps_marks.rs): the owner's destroyed scroll, known by its spell, comes unflagged.
  assert.equal(screenshotLabel({ id: 'f13', kind: 'loot', ts: 1, title: 'Spell: Reclaim Energy', detail: 'destroyed' }, none), undefined)
})
