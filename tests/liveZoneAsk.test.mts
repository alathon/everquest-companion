// When the kills merge stops asking for the live progression (efficiency review 2026-12-03,
// src/main/dataServer/liveZoneAsk.ts): once a served progression has dropped rows it can never say
// where its first zone line was, so it is not asked again until the turn moves.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { forgetLiveZone, liveZoneUnknowable, settleLiveZone } from '../src/main/dataServer/liveZoneAsk'

const progression = (zoneStart: number[], windowStart: number): unknown => ({
  expTs: [], expPct: [], expFlag: [], killTs: [], killZone: [], killCredit: [], witnessTs: [], recentKills: [], lootTs: [],
  zoneStart, zoneEnd: zoneStart.map(() => 0), zoneName: zoneStart.map(() => 'Inst'), offlineStart: [], offlineEnd: [], offlineCamped: [],
  levelTs: [], levelValue: [], aaGainTs: [], aaGainAmount: [], lastTs: 0, windowStart, dropped: windowStart === 0 ? 0 : 5
})

test('a capped progression settles the ask; no zone line yet and an unserved read do not', () => {
  forgetLiveZone()
  settleLiveZone(null)
  assert.equal(liveZoneUnknowable(), false, 'an unserved read said nothing')
  settleLiveZone(progression([], 0))
  assert.equal(liveZoneUnknowable(), false, 'no zone line yet: it can still come')
  settleLiveZone(progression([10], 0))
  assert.equal(liveZoneUnknowable(), false, 'a known line is history.ts\'s to keep')
  settleLiveZone(progression([10], 5))
  assert.equal(liveZoneUnknowable(), true, 'a progression that dropped rows can never say')
  forgetLiveZone()
  assert.equal(liveZoneUnknowable(), false, 'a new turn asks again')
})

test('the turn forgets it, and the kills read asks only while it can be answered, one read at a time', () => {
  const host = readFileSync(new URL('../src/main/dataServer/engineClientHost.ts', import.meta.url), 'utf8')
  const bump = /function bumpGen\(\)[\s\S]*?\n\}/.exec(host)
  assert.ok(bump)
  assert.match(bump[0], /forgetLiveZone\(\)/)
  const shim = readFileSync(new URL('../src/main/dataServer/serveShim.ts', import.meta.url), 'utf8')
  assert.match(shim, /liveHistory\.wantsLiveZone\(moduleId\) && !liveZoneUnknowable\(\)/)
  assert.match(shim, /liveZoneReads\.share\('progression'/)
})
