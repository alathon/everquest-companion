// The build plugin that ships the Quests tab's three data files packed (scripts/vite/questPackPlugin.ts):
// its transform, on the committed files and on paths the bundler hands it.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { packQuestFile, questPackFileOf, questPackPlugin } from '../scripts/vite/questPackPlugin'
import { hydrateQuestPack, loadQuestPack } from '../src/shared/quests/questPackCodec'
import type { QuestPackFiles } from '../src/shared/quests/questPackCodec'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const DIR = 'src/renderer/src/data/eqlegends'
const text = (name: string): string => readFileSync(join(ROOT, DIR, name), 'utf8')

test('the three files are known by path, whatever the drive, the slashes or the query', () => {
  assert.equal(questPackFileOf('C:\\git\\app\\src\\renderer\\src\\data\\eqlegends\\questDetails.json'), 'questDetails.json')
  assert.equal(questPackFileOf('/home/me/app/src/renderer/src/data/eqlegends/questItems.json?import'), 'questItems.json')
  assert.equal(questPackFileOf('/@fs/C:/git/app/src/renderer/src/data/eqlegends/questNpcs.json?t=1700000000'), 'questNpcs.json')
  // The catalog, the other data files and a like-named file elsewhere are left alone.
  assert.equal(questPackFileOf('/app/src/renderer/src/data/eqlegends/quests.json'), undefined)
  assert.equal(questPackFileOf('/app/src/renderer/src/data/eqlegends/mobs.json'), undefined)
  assert.equal(questPackFileOf('/app/tests/fixtures/questDetails.json'), undefined)
  assert.equal(questPackFileOf('/app/src/renderer/src/data/eqlegends/sub/questDetails.json'), undefined)
})

test('a file comes out packed, still JSON, and loads to what the plain file loads to', () => {
  const plain = { details: text('questDetails.json'), items: text('questItems.json'), npcs: text('questNpcs.json') }
  const packed = {
    details: packQuestFile(join(ROOT, DIR, 'questDetails.json'), plain.details),
    items: packQuestFile(join(ROOT, DIR, 'questItems.json'), plain.items),
    npcs: packQuestFile(join(ROOT, DIR, 'questNpcs.json'), plain.npcs)
  }
  const quests = (JSON.parse(text('quests.json')) as { quests: QuestPackFiles['quests'] }).quests
  const parse = (s: string | null): unknown => JSON.parse(s ?? 'null')
  for (const [kind, out] of Object.entries(packed)) {
    assert.ok(out !== null && out.length < plain[kind as keyof typeof plain].length, `${kind} is smaller packed`)
    assert.deepEqual([(parse(out) as { v: number }).v, (parse(out) as { k: string }).k], [1, kind])
  }
  const fromPacked = loadQuestPack({ details: parse(packed.details), items: parse(packed.items), npcs: parse(packed.npcs), quests })
  const fromPlain = hydrateQuestPack({ details: parse(plain.details), items: parse(plain.items), npcs: parse(plain.npcs), quests } as QuestPackFiles)
  assert.deepEqual(fromPacked, fromPlain)
  // A second pass over an already packed module changes nothing.
  assert.equal(packQuestFile(join(ROOT, DIR, 'questNpcs.json'), packed.npcs ?? ''), null)
})

test('any other module is left as it is, and the plugin runs before the JSON plugin', () => {
  assert.equal(packQuestFile('/app/src/renderer/src/data/eqlegends/quests.json', '{"quests":[]}'), null)
  assert.equal(packQuestFile('/app/src/renderer/src/App.tsx', 'export default 1'), null)
  const plugin = questPackPlugin()
  assert.equal(plugin.enforce, 'pre')
  const transform = plugin.transform as (code: string, id: string) => { code: string; map: null } | null
  assert.equal(transform('export default 1', '/app/src/main.ts'), null)
  const out = transform('{"Merko":{"zones":["North Kaladim"],"level":"30"}}', '/app/src/renderer/src/data/eqlegends/questNpcs.json')
  assert.deepEqual(JSON.parse(out?.code ?? 'null'), { v: 1, k: 'npcs', npcs: ['Merko'], zones: ['North Kaladim'], factions: [], words: ['30'], r: [[[1], 1]] })
})
