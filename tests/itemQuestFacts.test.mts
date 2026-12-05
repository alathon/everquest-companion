// An item's quest facts on its page (owner, 2026-10-22: Encoded Missive, given by Ty`Klerr for the
// Alchemical Solution quest and turned in to Dorian G`Wyn; "the code should also pick up information
// about who the item is supposed to be turned into").
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { questFactLines, questNote, relatedQuests, withQuestFields, type ItemQuestFacts } from '../src/shared/itemQuestFacts'
import { wikiPageText } from '../src/shared/wikiPage'
import type { GapRow } from '../src/shared/gaps'

const missive: ItemQuestFacts = {
  givenBy: { npc: 'Ty`Klerr', zone: 'Neriak - Foreign Quarter', keywords: ['Dorian', 'ready', 'report'] },
  turnedInTo: [{ npc: 'Dorian G`Wyn', n: 1 }],
  quests: ['Alchemical Solution']
}

// Owner, 2026-12-05 ("sure? your thoughts?"): the giver moved out of |notes into |dropsfrom, as the
// wiki writes a giver (WIKI.md, "Item handed out by an NPC"); the turn-in and the quest stay.
test('THE QUEST SENTENCE NAMES WHO TAKES IT AND THE QUEST; THE GIVER IS NOT IN IT', () => {
  assert.equal(questNote(missive), 'Turn in to [[Dorian G`Wyn]] for the [[Alchemical Solution]] quest.')
  assert.equal(questNote(missive, { mobPage: (n) => (n === 'Dorian G`Wyn' ? 'Dorian G`Wyn (Neriak)' : undefined) }), 'Turn in to [[Dorian G`Wyn (Neriak)]] for the [[Alchemical Solution]] quest.')
  // A giver and a quest, no turn-in: the quest alone.
  assert.equal(questNote({ givenBy: missive.givenBy, quests: ['Alchemical Solution'] }), 'Part of the [[Alchemical Solution]] quest.')
  // A giver alone: nothing for |notes.
  assert.equal(questNote({ givenBy: missive.givenBy }), undefined)
  assert.equal(questNote(undefined), undefined)
  assert.equal(relatedQuests(missive), '\n* [[Alchemical Solution]]')
  assert.deepEqual(questFactLines(missive), ['Given by Ty`Klerr in Neriak - Foreign Quarter (you said: Dorian, ready, report)', 'Turned in to Dorian G`Wyn', 'Quest: Alchemical Solution'])
  // The details show the giver on its own line (NpcGiftNote): the facts do not say it twice.
  assert.deepEqual(questFactLines(missive, true), ['Turned in to Dorian G`Wyn', 'Quest: Alchemical Solution'])
})

test('COPY WIKI PAGE FOR AN ITEM: THE GIVER UNDER |dropsfrom, THE TURN-IN IN |notes, THE QUEST IN |relatedquests', () => {
  const row = { domain: 'item', name: 'Encoded Missive', kinds: ['received'], count: 1, first: '', last: '', details: {}, questFacts: missive } as unknown as GapRow
  const page = wikiPageText(row, [], {}, { mobLocs: [{ mob: 'Ty`Klerr', points: [[-395.03, -228.06, 3.19]] }] })
  assert.ok(page.includes('|notes = Turn in to [[Dorian G`Wyn]] for the [[Alchemical Solution]] quest.'), page)
  assert.ok(page.includes('|dropsfrom = \n\n[[Neriak - Foreign Quarter]]\n\n* [[Ty`Klerr]] - Gives it to you when you say "Dorian", then "ready", then "report"\n'), page)
  assert.ok(!page.includes('Given by'), page)
  assert.ok(page.includes('|relatedquests = \n* [[Alchemical Solution]]'), page)
  // Left out in one click, as a keyword gift is: the giver goes, the rest stays.
  const left = wikiPageText({ ...row, edit: { noGiver: true } } as GapRow, [], {})
  assert.ok(!left.includes('dropsfrom'), left)
  assert.ok(left.includes('|notes = Turn in to [[Dorian G`Wyn]]'), left)
  // A guessed giver (a journal objective) is never written.
  const guess = { ...row, questFacts: { givenBy: { npc: 'Dorian G`Wyn', guess: true } } } as unknown as GapRow
  assert.ok(!wikiPageText(guess, [], {}).includes('dropsfrom'))
})

test('THE QUEST JOINS A SCREENSHOT\'S LORE NOTE, OR STANDS BEFORE THE STATSBLOCK ALONE', () => {
  const q = { questNote: 'Turn in to [[Dorian G`Wyn]].', relatedQuests: '\n* [[Alchemical Solution]]' }
  assert.deepEqual(withQuestFields([['itemname', 'X'], ['notes', '{{Item Lore|Likes moongazing.}}'], ['statsblock', 'S']], q), [
    ['itemname', 'X'],
    ['notes', '{{Item Lore|Likes moongazing.}}<br>\nTurn in to [[Dorian G`Wyn]].'],
    ['statsblock', 'S'],
    ['relatedquests', '\n* [[Alchemical Solution]]']
  ])
  assert.deepEqual(withQuestFields([['itemname', 'X'], ['statsblock', 'S']], { questNote: 'N' }), [['itemname', 'X'], ['notes', 'N'], ['statsblock', 'S']])
})

// Owner, 2026-10-22: "how come this doesn't include the something fishy quest?" Nikko Canti spoke
// his [help] line and a second later `You have been assigned the task 'Something Fishy'.`
test('COPY WIKI PAGE FOR AN NPC OR MERCHANT LISTS ITS QUESTS IN related_quests', () => {
  const nikko = { domain: 'mob', name: 'Nikko Canti', kinds: ['hailed'], count: 1, first: '', last: '', details: { samples: [] }, questFacts: { quests: ['Something Fishy'] } } as unknown as GapRow
  assert.ok(wikiPageText(nikko, [], {}).includes('| related_quests = \n\n* [[Something Fishy]]'))
  assert.ok(wikiPageText({ ...nikko, domain: 'merchant' }, [], {}).includes('| related_quests = \n\n* [[Something Fishy]]'))
  // No quest seen: the field stays open.
  assert.ok(wikiPageText({ ...nikko, questFacts: undefined } as unknown as GapRow, [], {}).includes('| related_quests = \n'))
})
