// The World map's line settings (shared/worldMap/linePrefs.ts; owner 2026-12-04: colour, glow, width and
// type of the route and the zone links, per style, with Reset to style defaults).

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { WORLD_LINE_DEFAULTS, WORLD_STYLES, WIDTH_RANGE, lineDash, lineGlow, readWorldLinePrefs, resetWorldLines, setWorldLine, worldLines } from '../src/shared/worldMap/linePrefs'

test('every style keeps the route primary: wider than its links and glowing or dashed', () => {
  for (const s of WORLD_STYLES) {
    const d = WORLD_LINE_DEFAULTS[s]
    assert.ok(d.route.width >= d.links.width * 2, `${s}: route ${String(d.route.width)} vs links ${String(d.links.width)}`)
    assert.notEqual(d.route.color, d.links.color, s)
  }
})

test('read back: widths clamp, colours must be #rrggbb, unknown fields and styles drop', () => {
  const prefs = readWorldLinePrefs({
    paint: { route: { width: 99, color: 'red', glow: -5, type: 'zigzag' }, links: { width: 0.1, color: '#ABCDEF', bogus: 1 } },
    neon: { route: { width: 3 } }
  })
  const l = worldLines(prefs, 'paint')
  assert.equal(l.route.width, WIDTH_RANGE.route[1])
  assert.equal(l.route.color, WORLD_LINE_DEFAULTS.paint.route.color, 'a colour that is not #rrggbb is the default')
  assert.equal(l.route.glow, 0)
  assert.equal(l.route.type, WORLD_LINE_DEFAULTS.paint.route.type)
  assert.equal(l.links.width, WIDTH_RANGE.links[0])
  assert.equal(l.links.color, '#abcdef')
  assert.deepEqual(Object.keys(prefs), ['paint'])
  assert.deepEqual(readWorldLinePrefs('garbage'), {})
  assert.deepEqual(readWorldLinePrefs(null), {})
})

test('a change is per style; setting it back to the default stores nothing; reset clears one style', () => {
  let p = setWorldLine({}, 'paint', 'route', { color: '#ff0000' })
  p = setWorldLine(p, 'ink', 'links', { type: 'dotted' })
  assert.equal(worldLines(p, 'paint').route.color, '#ff0000')
  assert.equal(worldLines(p, 'dark').route.color, WORLD_LINE_DEFAULTS.dark.route.color, 'other styles keep their own')
  p = setWorldLine(p, 'paint', 'route', { color: WORLD_LINE_DEFAULTS.paint.route.color })
  assert.equal(p.paint, undefined)
  p = resetWorldLines(p, 'ink')
  assert.deepEqual(p, {})
})

test('dash and glow follow the type and the glow amount', () => {
  assert.equal(lineDash('solid', 2), undefined)
  assert.ok(lineDash('dotted', 2)?.startsWith('0.1 '))
  assert.equal(lineDash('dashed', 2), '6.00 4.00')
  assert.equal(lineGlow({ color: '#000000', glow: 0, width: 2, type: 'solid' }), null)
  const strong = lineGlow({ color: '#000000', glow: 100, width: 2, type: 'solid' })
  const soft = lineGlow({ color: '#000000', glow: 20, width: 2, type: 'solid' })
  assert.ok(strong !== null && soft !== null && strong.width > soft.width && strong.opacity > soft.opacity)
})

test('the remembered choices: Painted, Fewest hops, route on, every layer (Plan quests too) off by default; junk reads as default', async () => {
  const { DEFAULT_WORLD_VIEW, readWorldViewPrefs } = await import('../src/shared/worldMap/viewPrefs')
  assert.deepEqual(readWorldViewPrefs(null), DEFAULT_WORLD_VIEW)
  assert.equal(DEFAULT_WORLD_VIEW.style, 'paint')
  assert.equal(DEFAULT_WORLD_VIEW.plan, false, 'owner 2026-12-04: the plan is a chip they turn on')
  assert.equal(DEFAULT_WORLD_VIEW.wish, false)
  assert.equal(DEFAULT_WORLD_VIEW.level, false)
  assert.equal(DEFAULT_WORLD_VIEW.ports, false, 'owner 2026-12-04: a Show Ports chip')
  assert.equal(readWorldViewPrefs(JSON.stringify({ ports: true })).ports, true, 'Ports is remembered')
  assert.equal(DEFAULT_WORLD_VIEW.clicks, false, 'owner 2026-12-04: a Clickables chip')
  assert.equal(DEFAULT_WORLD_VIEW.consumables, false, 'owner 2026-12-04: a Consumables chip')
  assert.equal(readWorldViewPrefs(JSON.stringify({ clicks: true })).clicks, true, 'Clickables is remembered')
  assert.equal(readWorldViewPrefs(JSON.stringify({ consumables: true })).consumables, true, 'Consumables is remembered')
  assert.equal(readWorldViewPrefs(JSON.stringify({ clicks: 1 })).clicks, false)
  assert.equal(DEFAULT_WORLD_VIEW.myPorts, true, 'owner 2026-12-04 K1: Use my ports is on once some are known')
  assert.equal(readWorldViewPrefs(JSON.stringify({ myPorts: false })).myPorts, false, 'Use my ports is remembered')
  assert.equal(readWorldViewPrefs(JSON.stringify({ plan: true })).plan, true, 'Plan quests is remembered')
  assert.equal(readWorldViewPrefs(JSON.stringify({ plan: 'yes' })).plan, false)
  assert.deepEqual(readWorldViewPrefs('{not json'), DEFAULT_WORLD_VIEW)
  const back = readWorldViewPrefs(JSON.stringify({ style: 'ink', mode: 'gain', route: false, wish: true, level: 'yes', lines: { ink: { route: { width: 2 } } } }))
  assert.equal(back.style, 'ink')
  assert.equal(back.mode, 'gain')
  assert.equal(back.route, false)
  assert.equal(back.wish, true)
  assert.equal(back.level, false)
  assert.equal(back.lines.ink?.route?.width, 2)
  assert.equal(readWorldViewPrefs(JSON.stringify({ style: 'neon' })).style, 'paint')
})

test('the plan page`s World map turns Plan quests on: the page writes the one-shot key the World view takes', async () => {
  const { WORLD_PLAN_ASK, takeWorldPlan } = await import('../src/renderer/src/features/maps/world/worldPlanPark')
  assert.equal(takeWorldPlan(), false, 'no sessionStorage (node): no ask, no throw')
  const page = readFileSync(new URL('../src/renderer/src/features/quests/QuestPlanPage.tsx', import.meta.url), 'utf8')
  assert.ok(page.includes(`const WORLD_PLAN_ASK = '${WORLD_PLAN_ASK}'`), 'the same key on both sides (the e2e world-map spec proves the arrival)')
})
