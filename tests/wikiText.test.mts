// The shared wikitext-to-view converter (src/shared/wikiText/): the first pass (templates, comments, media,
// HTML tables and lists), the inline reader, the block reader, the credit line and the links the app can
// open. Fixtures are real shapes copied from the cached quest pages (2026-12-05), held here so a wiki
// refresh cannot move them; one property reads every cached page.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { wikiTextBlocks } from '../src/shared/wikiText/wikiTextBlocks.ts'
import { wikiTextInline } from '../src/shared/wikiText/wikiTextInline.ts'
import { wikiTextSource } from '../src/shared/wikiText/wikiTextPrepass.ts'
import { expandTemplate } from '../src/shared/wikiText/wikiTextTemplates.ts'
import { wikiTextCredit, WIKI_TEXT_CHANGED } from '../src/shared/wikiText/wikiTextCredit.ts'
import { wikiTextLinkSite, wikiTextOpenUrl } from '../src/shared/wikiText/wikiTextLinks.ts'
import type { WikiBlock, WikiList, WikiRun } from '../src/shared/wikiText/wikiTextTypes.ts'
import { EQLWIKI_TEXT_LICENCE } from '../src/shared/wiki.ts'
import { allowedExternalUrl } from '../src/main/security.ts'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const QUEST_OPTS = { skipTable: /questTopTable/i }

/** Runs as one string: **bold**, _italic_, ~struck~, <link=>page>, {ext|url}, / for a break. */
function show(runs: readonly WikiRun[]): string {
  return runs
    .map((r) => {
      if (r.t === 'br') return ' / '
      const core = r.t === 'link' ? `<${r.s}${r.s === r.page ? '' : `=>${r.page ?? ''}`}>` : r.t === 'ext' ? `{${r.s}|${r.url ?? ''}}` : r.s
      return `${r.b === true ? '**' : ''}${r.i === true ? '_' : ''}${r.x === true ? '~' : ''}${core}${r.x === true ? '~' : ''}${r.i === true ? '_' : ''}${r.b === true ? '**' : ''}`
    })
    .join('')
}

function showList(l: WikiList, depth = 0): string[] {
  return l.items.flatMap((it, n) => {
    const mark = l.kind === 'ul' ? '*' : l.kind === 'ol' ? `${String(n + 1)}.` : it.term === true ? ';' : ':'
    return [`${'  '.repeat(depth)}${mark} ${show(it.runs)}`, ...it.sub.flatMap((s) => showList(s, depth + 1))]
  })
}

/** Blocks as lines a person can read in a failing assertion. */
function lines(blocks: readonly WikiBlock[]): string[] {
  return blocks.flatMap((b) => {
    if (b.k === 'h') return [`${'='.repeat(b.level)} ${show(b.runs)}`]
    if (b.k === 'p') return [show(b.runs)]
    if (b.k === 'list') return showList(b.list)
    if (b.k === 'table') return b.rows.map((row) => `| ${row.map((c) => `${c.head === true ? '!' : ''}${show(c.runs)}`).join(' | ')}`)
    return ['----']
  })
}

test('inline: quotes, links with trails and the pipe trick, outside links, breaks, entities', () => {
  assert.equal(show(wikiTextInline("'''You receive the [[Book of Scale]].'''")), '**You receive the ****<Book of Scale>****.**')
  assert.equal(show(wikiTextInline("''See also: [[Zimel's Blades (SoulFire)]]''")), "_See also: __<Zimel's Blades (SoulFire)>_")
  assert.equal(show(wikiTextInline("'''''both''''' and ''it'' plain")), '**_both_** and _it_ plain')
  assert.equal(show(wikiTextInline('Kill [[a walrus|walrus]]es and [[Shark]]s')), 'Kill <walruses=>A walrus> and <Sharks=>Shark>')
  assert.equal(show(wikiTextInline('[[Cazic Thule (Zone)|]] and [[Qeynos|North Qeynos]]')), '<Cazic Thule=>Cazic Thule (Zone)> and <North Qeynos=>Qeynos>')
  assert.equal(show(wikiTextInline('[[#Walkthrough|below]] and [[:Category:Quests|the quests]]')), 'below and the quests')
  assert.equal(show(wikiTextInline('[https://eqlwiki.com/Plane_of_Sky the Sky page] or https://youtu.be/x.')), '{the Sky page|https://eqlwiki.com/Plane_of_Sky} or {https://youtu.be/x|https://youtu.be/x}.')
  assert.equal(show(wikiTextInline('one<br>two<br />three')), 'one / two / three')
  assert.equal(show(wikiTextInline('5&nbsp;pp &amp; a &mdash; dash &#39;q&#39; &bogus;')), "5 pp & a — dash 'q' &bogus;")
  // the wiki shows a tag it does not know as written; layout tags go, marks stay
  assert.equal(show(wikiTextInline("He coughs <cough> and <span class='x'>spans</span> <s>old</s> <b>bold</b>")), 'He coughs <cough> and spans ~old~ **bold**')
  // an unclosed quote ends with its line
  assert.deepEqual(wikiTextInline("'''open").map((r) => r.b), [true])
})

test('templates: the ones that say something become words, the rest say nothing', () => {
  assert.equal(expandTemplate('exp'), "''You gain experience!!''")
  assert.equal(expandTemplate('YouGainExperience'), "''You gain experience!!''")
  assert.equal(expandTemplate('Item Lore|Top shard of the Obulus Medallion'), "''Top shard of the Obulus Medallion''")
  assert.equal(expandTemplate('Loc|Everfrost|-850, -1480').trim(), '-850, -1480')
  assert.equal(expandTemplate('loc|Misty Thicket| (600, -50), (400, -1250)|spawn points').trim(), 'spawn points ((600, -50), (400, -1250))')
  assert.equal(expandTemplate(':Fiery Avenger'), '[[Fiery Avenger]]')
  assert.equal(expandTemplate(':UNKNOWN'), 'UNKNOWN')
  assert.equal(expandTemplate('main|Monk Sash Quests'), "''Main article: [[Monk Sash Quests]]''")
  assert.equal(expandTemplate('Disambig3|[[Bone Chips Quests]]'), "''See also: [[Bone Chips Quests]]''")
  assert.equal(expandTemplate('#lsth:Plane of Sky|[[Bard]] Tests'), "''See [[Plane of Sky]]: [[Bard]] Tests''")
  assert.equal(expandTemplate('Classic Short'), 'Classic')
  for (const quiet of ['Classic Era', 'Velious Era', 'CheckboxList', 'End', 'SmIcon|696', 'box', 'Delete|Not in game', 'DNE', 'Unsolved', 'expand', 'cleanup', 'Namedmobpage\n| name = X', 'Some Template Nobody Knows|a|b']) {
    assert.equal(expandTemplate(quiet), '', quiet)
  }
  const set = lines(wikiTextBlocks('== Rewards ==\n\n{{Gear Set\n|Darkforge Bracer\n|Darkforge Breastplate\n}}'))
  assert.deepEqual(set, ['== Rewards', '* <Darkforge Bracer>', '* <Darkforge Breastplate>'])
})

test('Simple Quest: its reward, turn-ins and dialogue stay; its header facts are the screen\'s own (Cougarskin Boots Quest)', () => {
  const page = `{{Simple Quest
 |era=Velious
 |zone=Iceclad Ocean
 |quest giver=Ergrez Shortpaw
 |reward=Cougarskin Boots
 |turn-in={{:Medium Quality Cougarskin}} (drops from [[a snow cougar]] or named cougar)
 |turn-in 2=2 {{:Cutting Shells}} (ground spawn in the water in Cobalt Scar)
 |dialogue=TBD
}}

== Walkthrough ==

Ergrez will make you a pair of [[Cougarskin Boots]].

[[Category:Quests]]`
  assert.deepEqual(lines(wikiTextBlocks(page)), [
    '== Reward',
    '* <Cougarskin Boots>',
    '== Turn-ins',
    '1. <Medium Quality Cougarskin> (drops from <a snow cougar=>A snow cougar> or named cougar)',
    '2. 2 <Cutting Shells> (ground spawn in the water in Cobalt Scar)',
    '== Walkthrough',
    'Ergrez will make you a pair of <Cougarskin Boots>.'
  ])
})

const FIERY = `[[File:FA.png|thumb|The legendary blade [[Fiery Avenger]].]]

{| class="questTopTable"
! ''' Start Zone: '''
|[[Plane of Sky]]
|-
! ''' Quest Giver: '''
|Inte Akera
|}

== Reward ==

<ul><li> {{:Fiery Avenger}}
</li></ul>

== Checklist ==
: ''See also: [[Zimel's Blades (SoulFire)]], & [[Tome of Ages]]''

{{CheckboxList}}
* Swords
** Obtain a [[Ghoulbane]]
* [[Miragul's Robe]] and [[Miragul's Head|Head]]
** Obtain [[Miragul's Robe]] and [[Miragul's Head]] by killing [[Miragul]]- '''Only to whoever turned in the Phylactery!'''
{{end}}

== Walkthrough ==

Give Book of Scale to [[Oracle of K\`Arnon]] in exchange for [[Miragul's Phylactery]]:

: Oracle of K\`Arnon says, 'Unbelievable! The legendary Book of Scale is mine!'

<div class="facblock">
* Your faction standing with [[Oracle of K\`Arnon]] has been adjusted by 10.
* Your faction standing with Oracle of Marud has been adjusted by -10.
</div>

{{exp}}

<!-- an editor's note -->
==See also==

* [[Fiery Defender]] (Paladin Epic)

[[Category:Quests]]
[[Category:Plane of Sky]]`

test('a quest page (The Fiery Avenger): header box, images and categories out, checklist nested, dialogue indented', () => {
  assert.deepEqual(lines(wikiTextBlocks(FIERY, QUEST_OPTS)), [
    '== Reward',
    '* <Fiery Avenger>',
    '== Checklist',
    ": _See also: __<Zimel's Blades (SoulFire)>__, & __<Tome of Ages>_",
    '* Swords',
    '  * Obtain a <Ghoulbane>',
    "* <Miragul's Robe> and <Head=>Miragul's Head>",
    "  * Obtain <Miragul's Robe> and <Miragul's Head> by killing <Miragul>- **Only to whoever turned in the Phylactery!**",
    '== Walkthrough',
    "Give Book of Scale to <Oracle of K`Arnon> in exchange for <Miragul's Phylactery>:",
    ": Oracle of K`Arnon says, 'Unbelievable! The legendary Book of Scale is mine!'",
    '* Your faction standing with <Oracle of K`Arnon> has been adjusted by 10.',
    '* Your faction standing with Oracle of Marud has been adjusted by -10.',
    '_You gain experience!!_',
    '== See also',
    '* <Fiery Defender> (Paladin Epic)'
  ])
  // without the option the header box is a table like any other
  assert.ok(lines(wikiTextBlocks(FIERY)).includes('| !**Start Zone:** | <Plane of Sky>'))
})

test('lists nest as the wiki nests them: bullets, numbers, indents, terms', () => {
  const text = [';First turn-in', ': Hand him the bones.', '# [[Melatite]] (Dropped by clockworks)', '# Two [[Enchanted Platinum Bar|Enchanted Platinum Bars]]', '#* any bar works', ':* indented bullet', '::deeper words'].join('\n')
  assert.deepEqual(lines(wikiTextBlocks(text)), [
    '; First turn-in',
    ': Hand him the bones.',
    '1. <Melatite> (Dropped by clockworks)',
    '2. Two <Enchanted Platinum Bars=>Enchanted Platinum Bar>',
    '  * any bar works',
    ': ',
    '  * indented bullet',
    '  : deeper words'
  ])
  // a blank line ends a list; an item that says nothing and holds nothing goes
  assert.deepEqual(lines(wikiTextBlocks('* one\n* {{SmIcon|1}}\n\n* two')), ['* one', '* two'])
})

test('tables: the wiki\'s own (attributes, headers, ||) and HTML ones (Velious Class Armor Comparisons)', () => {
  const wiki = `{| class="eoTable2 sortable" style="width:60em;"
|+ Turn-ins
! Item !! Where
|-
| style="color:red" | [[Ghoulbane]] || Lower Guk
|-
| [[SoulFire]]
| crafted
* from the [[Zimel's Blades (SoulFire)|blades]]
|}`
  assert.deepEqual(lines(wikiTextBlocks(wiki)), ['| !Item | !Where', '| <Ghoulbane> | Lower Guk', "| <SoulFire> | crafted / • from the <blades=>Zimel's Blades (SoulFire)>"])
  assert.deepEqual((wikiTextBlocks(wiki)[0] as Extract<WikiBlock, { k: 'table' }>).caption?.map((r) => r.s), ['Turn-ins'])
  const html = `== [[Bard]] ==
'''Full Set Comparison'''<br>
<table class="eoTable">
<tr class=tableheader><td>'''Source'''</td><td>'''Set Name'''</td><td>'''AC'''</td></tr>
<tr><td>'''Thurgadin'''</td><td>Resonant Armor</td><td>152</td></tr>
</table>`
  assert.deepEqual(lines(wikiTextBlocks(html)), ['== <Bard>', '**Full Set Comparison**', '| **Source** | **Set Name** | **AC**', '| **Thurgadin** | Resonant Armor | 152'])
})

test('first pass: nowiki stays literal, comments and galleries go, an unclosed header box stops at the next heading, and a second pass changes nothing', () => {
  const nowiki = '* Your faction standing with <nowiki>[[Eldritch Collective]]</nowiki> has been adjusted by 15.'
  assert.deepEqual(lines(wikiTextBlocks(nowiki)), ['* Your faction standing with [[Eldritch Collective]] has been adjusted by 15.'])
  assert.deepEqual(lines(wikiTextBlocks('a<!-- hidden\nline -->b\n<gallery>\nx.png\n</gallery>\n<ref>a source</ref>c __NOTOC__')), ['ab', 'c'])
  const open = '{| class="questTopTable"\n! Start Zone:\n| [[Rivervale]]\n== Walkthrough ==\nGo.'
  assert.deepEqual(lines(wikiTextBlocks(open, QUEST_OPTS)), ['== Walkthrough', 'Go.'])
  const quote = lines(wikiTextBlocks('<blockquote>\nHe says, hello.\n\nAnd more.\n</blockquote>'))
  assert.deepEqual(quote, [': He says, hello.', ': And more.'])
  for (const text of [FIERY, nowiki, open]) {
    const once = wikiTextSource(text, QUEST_OPTS)
    assert.equal(wikiTextSource(once, QUEST_OPTS), once)
    assert.deepEqual(wikiTextBlocks(once, QUEST_OPTS), wikiTextBlocks(text, QUEST_OPTS))
  }
})

test('a heading with nothing under it goes; one whose sub-section has text stays', () => {
  assert.deepEqual(lines(wikiTextBlocks('== A ==\n{{Classic Era}}\n== B ==\n=== C ===\ntext\n== D ==\n[[File:x.png]]')), ['== B', '=== C', 'text'])
})

test('every cached quest page converts: nothing raw reaches the screen, and the first pass is idempotent', () => {
  const dir = join(ROOT, 'scripts/sources/cache/quests')
  const raw = /\{\{|\}\}|\{\||\|\}|\[\[\s*(?:file|image|category)\s*:|<\/?(?:td|tr|th|table|div|ul|ol|li|ref|gallery|nowiki|blockquote)\b|<!--/i
  // the runs' own words (not show(): its <label=>page> marks would read as tags)
  const words = (runs: readonly WikiRun[]): string[] => runs.map((r) => r.s)
  const listWords = (l: WikiList): string[] => l.items.flatMap((it) => [...words(it.runs), ...it.sub.flatMap(listWords)])
  const texts = (b: WikiBlock): string[] => {
    if (b.k === 'list') return listWords(b.list)
    if (b.k === 'table') return b.rows.flat().flatMap((c) => words(c.runs))
    return b.k === 'hr' ? [] : words(b.runs)
  }
  const pages = readdirSync(dir).filter((f) => f.endsWith('.wikitext'))
  assert.ok(pages.length > 0)
  for (const f of pages) {
    const text = readFileSync(join(dir, f), 'utf8')
    const src = wikiTextSource(text, QUEST_OPTS)
    assert.equal(wikiTextSource(src, QUEST_OPTS), src, `${f}: a second pass changed it`)
    const bad = wikiTextBlocks(src, QUEST_OPTS).flatMap(texts).filter((s) => raw.test(s))
    assert.deepEqual(bad, [], f)
  }
})

test('the credit names the page, its revision, its writers and the licence, each linked where the app can open it', () => {
  const c = wikiTextCredit("Zimel's Blades (SoulFire)", 175886)
  assert.equal(c.pageUrl, "https://eqlwiki.com/Zimel's_Blades_(SoulFire)")
  assert.equal(c.revUrl, 'https://eqlwiki.com/index.php?oldid=175886')
  assert.equal(c.historyUrl, 'https://eqlwiki.com/index.php?title=Zimel%27s_Blades_(SoulFire)&action=history')
  assert.equal(c.changed, WIKI_TEXT_CHANGED)
  assert.deepEqual([c.licence.short, c.licence.deed, c.licence.credit], ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'EverQuest Legends Wiki'])
  for (const url of [c.pageUrl, c.revUrl, c.historyUrl, EQLWIKI_TEXT_LICENCE.deed, EQLWIKI_TEXT_LICENCE.about]) assert.equal(allowedExternalUrl(url ?? ''), url, url)
  // no revision, no revision link; the note is the screen's own when it gives one
  const bare = wikiTextCredit('The Fiery Avenger', undefined, 'Shown as is.')
  assert.deepEqual([bare.rev, bare.revUrl, bare.changed], [undefined, undefined, 'Shown as is.'])
})

test('an outside link opens only where main would open it; any other names its site', () => {
  for (const url of ['https://eqlwiki.com/Plane_of_Sky', 'https://wiki.project1999.com/Ghoulbane', 'https://www.eqlwiki.com/x']) {
    assert.equal(wikiTextOpenUrl(url), url)
    assert.equal(allowedExternalUrl(url), url)
  }
  for (const url of ['http://eqlwiki.com/x', 'https://everquest.allakhazam.com/db/quest.html?quest=1', 'https://youtu.be/abc', 'file:///C:/x.exe', 'not a url', undefined]) {
    assert.equal(wikiTextOpenUrl(url), undefined, String(url))
  }
  assert.equal(wikiTextLinkSite('http://www.bonzz.com/eq/page'), 'bonzz.com')
  assert.equal(wikiTextLinkSite('junk'), '')
})
