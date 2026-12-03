// The wiki's {{Delete}} tag on a quest page (QuestDetail.wikiDeleted): read by the builder from the
// cached page as it is (scripts/sources/questInfo.ts `wikiDeletedReason`), kept outside `rulesHash`
// (scripts/sources/questReviewCompare.ts), so adding it moved no stored review's hash.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wikiDeletedReason } from '../scripts/sources/questInfo'
import { rulesHash } from '../scripts/sources/questReviewCompare'
import { QUEST_WIKI_DELETED_DEFAULT } from '../src/shared/quests/questWikiDeleted'
import type { QuestDetail } from '../src/shared/quests/types'

test('the five shapes the quest cache holds, and a page with none', () => {
  assert.equal(wikiDeletedReason('{{Delete|No longer in game}}\n\n== Walkthrough =='), 'No longer in game')
  assert.equal(wikiDeletedReason('{{delete|not present in game}}\n{{Classic Era}}'), 'not present in game')
  assert.equal(
    wikiDeletedReason('\n{{delete|quest was revamped, and this one is no longer valid a new page has been made for the updated quest}}\n'),
    'quest was revamped, and this one is no longer valid a new page has been made for the updated quest'
  )
  assert.equal(wikiDeletedReason('text\n\n{{delete|Duplicate page and wrong spelling}}\n'), 'Duplicate page and wrong spelling')
  assert.equal(wikiDeletedReason('{{Delete}}\n{{Classic Era}}'), QUEST_WIKI_DELETED_DEFAULT)
  assert.equal(wikiDeletedReason('{{Delete}}{{DNE}}\n'), QUEST_WIKI_DELETED_DEFAULT)
  assert.equal(wikiDeletedReason('{{Delete}} Not relevant in EQ Legends. The boss drops the key.'), QUEST_WIKI_DELETED_DEFAULT, 'text after a bare tag is no reason')
  assert.equal(wikiDeletedReason('{{Classic Era}}\n== Walkthrough ==\nDelete the old note.\n'), undefined)
  assert.equal(wikiDeletedReason('{{Unsolved}}{{Deleted items}}{{DeleteMe}}'), undefined, 'another template whose name starts the same is no tag')
})

test('an unclosed tag runs to the end of its line; markup is stripped (Rat Teeth)', () => {
  assert.equal(wikiDeletedReason('\n\n{{delete|This quest was replaced with the revamped Fang Tooth quest]]\n\n== Walkthrough =='), 'This quest was replaced with the revamped Fang Tooth quest')
  assert.equal(wikiDeletedReason("{{delete|replaced by [[Fang Tooth Quest|the '''Fang Tooth''' quest]]}}"), 'replaced by the Fang Tooth quest')
  assert.equal(wikiDeletedReason('{{delete|}}'), QUEST_WIKI_DELETED_DEFAULT, 'an empty reason is no reason')
  assert.equal(wikiDeletedReason('{{delete|reason=dup|Old page}}'), 'Old page', 'the first UNNAMED parameter')
})

test('any case; the first tag on the page; cut at 160 characters', () => {
  assert.equal(wikiDeletedReason('{{ DELETE | No longer in game }}'), 'No longer in game')
  assert.equal(wikiDeletedReason('{{delete|first}}\n{{Delete|second}}'), 'first')
  const long = wikiDeletedReason(`{{delete|${'word '.repeat(60)}}}`)
  assert.ok(long !== undefined && long.length <= 160 && long.startsWith('word word'))
})

test('a tag inside a comment or <nowiki> is no tag', () => {
  // The quest cache has no such case today (2026-12-02); an editor's note must not hide a live quest.
  assert.equal(wikiDeletedReason('<!-- {{Delete|No longer in game}} -->\n== Walkthrough =='), undefined)
  assert.equal(wikiDeletedReason('Use <nowiki>{{Delete}}</nowiki> to tag a page.'), undefined)
  assert.equal(wikiDeletedReason('<!-- old -->{{Delete|No longer in game}}'), 'No longer in game')
})

test('rulesHash leaves wikiDeleted out: a page that gains the tag keeps its hash', () => {
  const d: QuestDetail = { pageId: 1, pageRev: 2, stepsFrom: 'walkthrough', steps: [{ id: 'a', order: 0, kind: 'talk', text: 'Hail Merko' }] }
  assert.equal(rulesHash({ ...d, wikiDeleted: 'No longer in game' }), rulesHash(d))
  assert.equal(rulesHash({ ...d, wikiDeleted: QUEST_WIKI_DELETED_DEFAULT }), rulesHash(d))
  assert.notEqual(rulesHash({ ...d, unsolved: true }), rulesHash(d), 'what the rules read still moves it')
})
