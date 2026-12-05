// Publish to wiki from the Gaps tab (src/shared/wikiPublish.ts, src/main/wikiEdit/client.ts and
// publish.ts; plans/2026-11-29-gaps-publish.md) against a scripted fake wiki: the plan a fresh read
// gives, the grants, the review ticket, the edit guards (createonly or nocreate + baserevid, never
// both), the refusals that stop, and the lost answer checked by a re-read. `fetch` is a stub;
// nothing here reaches a network.

import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import type { FetchLike } from '../src/main/dropObs/client'
import { createEditClient } from '../src/main/wikiEdit/client'
import { createPublisher, REVIEW_KEEP_MS, type Credentials } from '../src/main/wikiEdit/publish'
import { foldDiff, lineDiff, missingGrantWords, planPublish, redirectTarget, type PageRead } from '../src/shared/wikiPublish'
import { resetWikiUsage, wikiUsageSummary, WIKI_UA } from '../src/main/wikiUsage'

const MOB_PAGE = ['{{Classic Era}}', '{{Namedmobpage', '| name = A test rat', '| level = ', '| location = (1, 2)', '| description = A rat, written by a person.', '}}', '[[Category:Befallen]]'].join('\n')
const MOB_DRAFT = ['{{Classic Era}}', '{{Namedmobpage', '| name = A test rat', '| level = 3-5', '| location = (9, 9)', '| description = ', '}}'].join('\n')

// ---- the plan ----

const missing = (over: Partial<Extract<PageRead, { exists: false }>> = {}): PageRead => ({ exists: false, title: 'A test rat', starttimestamp: '2026-11-29T10:00:00Z', ...over })
const page = (text: string, over: Partial<Extract<PageRead, { exists: true }>> = {}): PageRead => ({ exists: true, title: 'A test rat', revid: 100, timestamp: '2026-11-01T00:00:00Z', starttimestamp: '2026-11-29T10:00:00Z', text, ...over })

test('A MISSING PAGE IS A CREATE of the whole draft, in the form the wiki stores', () => {
  const plan = planPublish(missing(), 'line one\r\nline two  \n\n', 'create')
  assert.equal(plan.kind, 'create')
  assert.equal(plan.kind === 'create' && plan.text, 'line one\nline two')
  assert.match(plan.kind === 'create' ? plan.summary : '', /^New page from in-game observations/)
})

test('NO SECOND PAGE: the same title in other capitals, a redirect, or any existing page for a create-only row is refused', () => {
  assert.match(String((planPublish(missing({ otherCase: 'A Test Rat' }), 'x', 'mob') as { reason: string }).reason), /A Test Rat \(other capitals\)/)
  assert.match(String((planPublish(page('#REDIRECT [[A rat]]', { redirectTo: 'A rat' }), MOB_DRAFT, 'mob') as { reason: string }).reason), /redirect to A rat/)
  assert.equal(planPublish(page('anything'), 'x', 'create').kind, 'refuse')
  assert.equal(planPublish(page('free text, no box'), MOB_DRAFT, 'mob').kind, 'refuse')
  assert.equal(planPublish(missing(), '  \n', 'create').kind, 'refuse')
})

test("A MOB PAGE UPDATE FILLS ONLY EMPTY FIELDS and keeps the page's other text word for word", () => {
  const plan = planPublish(page(MOB_PAGE), MOB_DRAFT, 'mob')
  assert.equal(plan.kind, 'update')
  if (plan.kind !== 'update') return
  assert.deepEqual(plan.filled, ['level'])
  assert.match(plan.text, /\| level = 3-5/)
  assert.match(plan.text, /\| location = \(1, 2\)/, 'a filled field is never written over')
  assert.match(plan.text, /A rat, written by a person\./, "the page's own words stay")
  assert.match(plan.text, /\[\[Category:Befallen\]\]/)
  assert.equal(plan.oldText, MOB_PAGE)
  assert.match(plan.summary, /Filled empty fields \(level\)/)
  const full = MOB_PAGE.replace('| level = ', '| level = 7')
  assert.match(String((planPublish(page(full), MOB_DRAFT, 'mob') as { reason: string }).reason), /Nothing to add/)
})

test('THE DIFF shows changed lines with three lines of context and folds the rest', () => {
  const before = Array.from({ length: 20 }, (_, i) => `line ${String(i)}`).join('\n')
  const after = before.replace('line 10', 'line ten')
  const d = lineDiff(before, after)
  assert.deepEqual(d.filter((l) => l.op !== 'same'), [{ op: 'del', text: 'line 10' }, { op: 'add', text: 'line ten' }])
  const shown = foldDiff(d)
  assert.deepEqual(shown.map((l) => l.op), ['fold', 'same', 'same', 'same', 'del', 'add', 'same', 'same', 'same', 'fold'])
  assert.equal(shown[0].text, '… 7 unchanged lines …')
  assert.equal(redirectTarget('#redirect [[Wooden Heart|x]]'), 'Wooden Heart')
})

test('THE GRANTS: missing edit or create rights are named as Special:BotPasswords shows them', () => {
  assert.equal(missingGrantWords(['read', 'edit', 'createpage']), null)
  assert.match(String(missingGrantWords(['read', 'edit'])), /cannot create pages.*"Create, edit, and move pages"/)
  assert.match(String(missingGrantWords(['read'])), /"Edit existing pages" and "Create, edit, and move pages"/)
})

// ---- the client and the publisher against a fake wiki ----

const T0 = Date.parse('2026-11-29T10:00:00.000Z')
let t = T0
const now = (): number => t

interface Seen {
  method: string
  params: Record<string, string>
  headers: Record<string, string>
  at: number
}
type Answer = { status?: number; body?: unknown } | 'network'
type Handler = (p: Record<string, string>) => Answer | undefined

let seen: Seen[] = []
let handler: Handler = () => undefined
let rights = ['read', 'edit', 'createpage']
let wikiText: string | null = null

function happy(p: Record<string, string>): Answer {
  if (p.meta === 'tokens' && p.type === 'login') return { body: { query: { tokens: { logintoken: 'LT' } } } }
  if (p.action === 'login') return { body: { login: { result: 'Success' } } }
  if (p.meta === 'userinfo') return { body: { query: { userinfo: { id: 42, name: 'Kaltinril', rights } } } }
  if (p.meta === 'tokens' && p.type === 'csrf') return { body: { query: { tokens: { csrftoken: 'CSRF+\\' } } } }
  if (p.action === 'query' && p.titles !== undefined) {
    const pg = wikiText === null ? { title: p.titles, missing: true } : { title: p.titles, pageid: 7, revisions: [{ revid: 100, timestamp: '2026-11-01T00:00:00Z', slots: { main: { content: wikiText } } }] }
    return { body: { curtimestamp: '2026-11-29T10:00:00Z', query: { pages: [pg], search: [] } } }
  }
  if (p.action === 'edit') return { body: { edit: { result: 'Success', title: p.title, newrevid: 101, newtimestamp: '2026-11-29T10:00:05Z' } } }
  return { status: 400, body: { error: { code: 'unexpected', info: JSON.stringify(p) } } }
}

const fakeFetch: FetchLike = (url, init) => {
  const params = Object.fromEntries(new URLSearchParams(init.method === 'GET' ? url.split('?')[1] : init.body))
  seen.push({ method: init.method, params, headers: init.headers, at: t })
  const a = handler(params) ?? happy(params)
  if (a === 'network') return Promise.reject(new Error('timeout'))
  return Promise.resolve(new Response(JSON.stringify(a.body ?? {}), { status: a.status ?? 200, headers: { 'content-type': 'application/json' } }))
}

let creds: Credentials | null = { username: 'Kaltinril@companion', password: 's3cret-pass' }

function publisher(): ReturnType<typeof createPublisher> {
  const client = createEditClient({ fetch: fakeFetch, now, sleep: (ms) => Promise.resolve(void (t += ms)) })
  return createPublisher({ client, credentials: () => Promise.resolve(creds), now })
}

const edits = (): Seen[] => seen.filter((s) => s.params.action === 'edit')

beforeEach(() => {
  seen = []
  handler = () => undefined
  rights = ['read', 'edit', 'createpage']
  wikiText = null
  creds = { username: 'Kaltinril@companion', password: 's3cret-pass' }
  t = T0
  resetWikiUsage()
})

test('SIGN-IN without the edit and create grants says which to tick, and signs nothing in', async () => {
  rights = ['read', 'eoz-submit-observations']
  const p = publisher()
  const r = await p.signIn()
  assert.equal(r.ok, false)
  assert.match(r.ok ? '' : r.message, /"Edit existing pages" and "Create, edit, and move pages"/)
  assert.equal(p.signedInAs(), '')
  assert.equal((await p.review('A test rat', 'x', 'create')).ok, false, 'no review before a sign-in')
  creds = null
  const none = await p.signIn()
  assert.match(none.ok ? '' : none.message, /Save a Bot password/)
})

test('A NEW PAGE: the review reads the exact title (no redirect follow), then Publish sends createonly and never nocreate', async () => {
  const p = publisher()
  assert.deepEqual(await p.signIn(), { ok: true, account: 'Kaltinril' })
  const rev = await p.review('A test rat', 'the page', 'create')
  assert.ok(rev.ok && rev.plan.kind === 'create')
  const read = seen.find((s) => s.params.titles !== undefined)
  assert.equal(read?.params.redirects, undefined, 'a redirect is read as itself')
  assert.equal(read?.params.curtimestamp, '1')
  assert.equal(edits().length, 0, 'nothing is written by a review')
  const out = await p.publish(rev.ticket, rev.plan.kind === 'create' ? rev.plan.text : '')
  assert.deepEqual(out, { ok: true, title: 'A test rat', revid: 101, nochange: false, message: 'Published A test rat (revision 101).' })
  const e = edits()[0].params
  assert.equal(e.createonly, '1')
  assert.equal(e.nocreate, undefined)
  assert.equal(e.baserevid, undefined)
  assert.equal(e.assert, 'user')
  assert.equal(e.assertuser, 'Kaltinril')
  assert.equal(e.token, 'CSRF+\\')
  assert.equal(e.text, 'the page')
  assert.match(e.md5, /^[0-9a-f]{32}$/)
  assert.ok(e.summary.length > 0)
  assert.equal(edits()[0].method, 'POST')
  assert.ok(seen.every((s) => s.headers['User-Agent'] === WIKI_UA))
  assert.ok(seen.every((s, i) => i === 0 || s.at - seen[i - 1].at >= 1000), 'one request a second')
  assert.match(String(wikiUsageSummary()), /wiki publish \d+/)
  assert.equal((await p.publish(rev.ticket, 'the page')).ok, false, 'a review publishes once')
  assert.equal(edits().length, 1)
})

// The wiki's API_Documentation: "Update: nocreate=1&baserevid=REVIEWED_REVISION, plus the query's
// starttimestamp". Never basetimestamp: with it MediaWiki ignores a conflict with the same account's own
// later edit (paraminfo, basetimestamp: "Self-conflicts are ignored"), so a change the player made in
// the browser after the review would be overwritten by the reviewed text.
test('AN UPDATE is pinned to the reviewed revision: nocreate + baserevid + starttimestamp, never basetimestamp or createonly', async () => {
  wikiText = MOB_PAGE
  const p = publisher()
  await p.signIn()
  const rev = await p.review('A test rat', MOB_DRAFT, 'mob')
  assert.ok(rev.ok && rev.plan.kind === 'update')
  await p.publish(rev.ticket, rev.plan.text)
  const e = edits()[0].params
  assert.equal(e.nocreate, '1')
  assert.equal(e.baserevid, '100')
  assert.equal(e.starttimestamp, '2026-11-29T10:00:00Z')
  assert.equal(e.basetimestamp, undefined, 'a self-conflict must stay a conflict')
  assert.equal(e.createonly, undefined)
  const keys = Object.keys(e)
  assert.ok(keys.indexOf('token') > keys.indexOf('text'), 'the token goes after the text (paraminfo, edit token)')
})

test('ANY CHANGE SINCE THE REVIEW stops the publish: the text, the saved account, or an old review', async () => {
  const p = publisher()
  await p.signIn()
  let rev = await p.review('A test rat', 'the page', 'create')
  assert.ok(rev.ok)
  assert.match(String((await p.publish(rev.ticket, 'the page, changed') as { message: string }).message), /text changed since your review/)
  rev = await p.review('A test rat', 'the page', 'create')
  creds = { username: 'Someone@else', password: 'x' }
  assert.match(String((await p.publish(rev.ok ? rev.ticket : '', 'the page') as { message: string }).message), /account changed/)
  creds = { username: 'Kaltinril@companion', password: 's3cret-pass' }
  await p.signIn()
  rev = await p.review('A test rat', 'the page', 'create')
  t += REVIEW_KEEP_MS + 1
  assert.match(String((await p.publish(rev.ok ? rev.ticket : '', 'the page') as { message: string }).message), /more than 30 minutes old/)
  assert.equal(edits().length, 0)
})

for (const [code, words] of [
  ['editconflict', /Someone edited A test rat after your review/],
  ['articleexists', /Someone created A test rat after your review/],
  ['protectedpage', /is protected/],
  ['permissiondenied', /may not make this edit/],
  ['badtoken', /sign-in lapsed/],
  ['assertuserfailed', /sign-in lapsed/],
  ['ratelimited', /editing too fast/]
] as const) {
  test(`A REFUSAL STOPS: ${code} is said in words and never retried`, async () => {
    handler = (p) => (p.action === 'edit' ? { body: { error: { code, info: 'no' } } } : undefined)
    const p = publisher()
    await p.signIn()
    const rev = await p.review('A test rat', 'the page', 'create')
    const out = await p.publish(rev.ok ? rev.ticket : '', 'the page')
    assert.equal(out.ok, false)
    assert.match(out.ok ? '' : out.message, /^Nothing was published\./)
    assert.match(out.ok ? '' : out.message, words)
    assert.equal(edits().length, 1, 'one edit request, no retry')
  })
}

test('A CAPTCHA is a refusal: said, not answered', async () => {
  handler = (p) => (p.action === 'edit' ? { body: { edit: { result: 'Failure', captcha: { type: 'image', id: '1' } } } } : undefined)
  const p = publisher()
  await p.signIn()
  const rev = await p.review('A test rat', 'the page', 'create')
  const out = await p.publish(rev.ok ? rev.ticket : '', 'the page')
  assert.match(out.ok ? '' : out.message, /CAPTCHA/)
  assert.equal(edits().length, 1)
})

test('A LOST ANSWER after the POST is checked by a re-read: landed, not landed, or unknown; never sent again', async () => {
  // Landed: the page now holds our text.
  handler = (p) => {
    if (p.action !== 'edit') return undefined
    wikiText = p.text
    return 'network'
  }
  let p = publisher()
  await p.signIn()
  let rev = await p.review('A test rat', 'the page', 'create')
  let out = await p.publish(rev.ok ? rev.ticket : '', 'the page')
  assert.equal(out.ok, true)
  assert.match(out.ok ? out.message : '', /now has your text \(revision 100\)/)
  assert.equal(edits().length, 1)
  // Not landed: the page is still missing.
  seen = []
  wikiText = null
  handler = (p2) => (p2.action === 'edit' ? 'network' : undefined)
  p = publisher()
  await p.signIn()
  rev = await p.review('A test rat', 'the page', 'create')
  out = await p.publish(rev.ok ? rev.ticket : '', 'the page')
  assert.equal(out.ok, false)
  assert.match(out.ok ? '' : out.message, /does not show your change/)
  assert.equal(!out.ok && out.reviewAgain, true)
  assert.equal(edits().length, 1)
  // Unknown: the re-read fails too.
  seen = []
  let reviewed = false
  handler = (p3) => (p3.action === 'edit' ? 'network' : p3.titles !== undefined && reviewed ? 'network' : undefined)
  p = publisher()
  await p.signIn()
  rev = await p.review('A test rat', 'the page', 'create')
  reviewed = true
  out = await p.publish(rev.ok ? rev.ticket : '', 'the page')
  assert.match(out.ok ? '' : out.message, /could not be checked/)
  assert.equal(!out.ok && out.reviewAgain, false)
  assert.equal(edits().length, 1)
})

test('THE SAME TITLE IN OTHER CAPITALS on a missing page is caught by the review read', async () => {
  handler = (p) => (p.titles !== undefined ? { body: { curtimestamp: '2026-11-29T10:00:00Z', query: { pages: [{ title: p.titles, missing: true }], search: [{ title: 'A Test Rat' }] } } } : undefined)
  const p = publisher()
  await p.signIn()
  const rev = await p.review('A test rat', 'the page', 'create')
  assert.ok(rev.ok && rev.plan.kind === 'refuse' && rev.ticket === '')
  assert.equal((await p.publish('', 'the page')).ok, false)
  assert.equal(edits().length, 0)
})
