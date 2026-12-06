// wikiEdit/client.ts — the wiki API calls behind Publish to wiki on the Gaps tab, and nothing else:
// sign in with the player's Bot password (`action=login`), read the account's rights
// (`meta=userinfo`), read one page fresh, and `action=edit` (plans/2026-11-29-gaps-publish.md; the
// wiki's API_Documentation, "Authentication" and editing). The one door to `action=edit` in the app
// (tests/wikiTraffic.test.mts pins it).
//
// Electron-free and network-free by itself: the caller hands in `fetch`, so the tests stub it and
// send nothing. Cookies live in this object's memory; the password goes in a POST body and is never
// logged, thrown or written. Every request names the fork (WIKI_UA), is spaced at least a second
// from the one before, and is counted in this machine's wiki ledger under `wiki publish`.
//
// An edit is never retried here: a refusal is thrown as WikiRefusal (or returned as a captcha), and
// a lost answer as WikiUncertain, so the caller re-reads the page before anything else.

import { createHash } from 'node:crypto'
import { WIKI_API } from '../wikiClient'
import { recordAppWikiCall, WIKI_UA } from '../wikiUsage'
import { absorbCookies, apiError, retryAfter, WikiRefusal, WikiUncertain, type FetchLike, type Json } from '../dropObs/client'
import { redirectTarget, type PageRead } from '../../shared/wikiPublish'

export const FEATURE = 'wiki publish'

export interface EditAccount {
  id: number
  name: string
  rights: string[]
}

/** One edit: a new page (`createonly`) or an update pinned to the revision the player reviewed.
 *  An update sends `baserevid` + `starttimestamp`, as the wiki's API_Documentation says, and never
 *  `basetimestamp`: with it MediaWiki ignores a conflict with the same account's own later edit
 *  (its paraminfo: "Self-conflicts are ignored"; ApiEditPage sets no edit time when baserevid is
 *  given, "Otherwise, conflicts would be ignored"), so a page the player changed in the browser
 *  after the review would lose that change to the reviewed text. */
export type EditRequest =
  | { kind: 'create'; title: string; text: string; summary: string }
  | { kind: 'update'; title: string; text: string; summary: string; baserevid: number; starttimestamp: string }

export interface EditResult {
  revid: number
  title: string
  nochange: boolean
}

export interface EditClientOptions {
  fetch: FetchLike
  sleep?: (ms: number) => Promise<void>
  now?: () => number
  spacingMs?: number
  timeoutMs?: number
}

export interface EditClient {
  /** Sign in and read the account: named, not temporary, not blocked, with its rights. */
  signIn(username: string, password: string): Promise<EditAccount>
  account(): EditAccount | null
  /** The page as it is now, by its exact title: never follows a redirect. */
  readPage(title: string): Promise<PageRead>
  edit(req: EditRequest): Promise<EditResult>
  forget(): void
}

const obj = (v: unknown): Json => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {})
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

function kindOf(params: Record<string, string>): string {
  const sub = params.meta ?? params.prop
  return sub ? `${params.action}/${sub}` : params.action
}

/** A search hit with the same title in other capitals (a second page would be a duplicate). */
function otherCaseOf(query: Json, title: string): string | undefined {
  const hits = Array.isArray(query.search) ? (query.search as unknown[]) : []
  const want = title.toLowerCase()
  return hits.map((h) => str(obj(h).title)).find((t) => t !== title && t.toLowerCase() === want)
}

/** A page that exists: its newest revision, and where it redirects when it is a redirect. */
function existingRead(page: Json, title: string, starttimestamp: string): PageRead {
  const rev = obj(Array.isArray(page.revisions) ? page.revisions[0] : undefined)
  const revid = rev.revid
  const text = obj(obj(rev.slots).main).content
  if (typeof revid !== 'number' || typeof text !== 'string' || str(rev.timestamp) === '') throw new WikiUncertain('eqc-bad-page')
  const read: PageRead = { exists: true, title, revid, timestamp: str(rev.timestamp), starttimestamp, text }
  return page.redirect === true ? { ...read, redirectTo: redirectTarget(text) ?? '?' } : read
}

/** The query answer as a PageRead. */
export function asPageRead(body: Json, asked: string): PageRead {
  const query = obj(body.query)
  const page = obj(Array.isArray(query.pages) ? query.pages[0] : undefined)
  const starttimestamp = str(body.curtimestamp)
  const title = str(page.title) || asked
  if (page.invalid === true) throw new WikiRefusal('invalidtitle', `the wiki cannot have a page titled ${asked}`)
  if (starttimestamp === '') throw new WikiUncertain('eqc-no-timestamp')
  if (page.missing !== true) return existingRead(page, title, starttimestamp)
  const otherCase = otherCaseOf(query, title)
  return otherCase === undefined ? { exists: false, title, starttimestamp } : { exists: false, title, starttimestamp, otherCase }
}

/** The edit answer: a new revision, no change, or a refusal (a captcha or another failure). */
export function asEditResult(body: Json): EditResult {
  const e = obj(body.edit)
  if (e.result !== 'Success') {
    if ('captcha' in e) throw new WikiRefusal('captcha', 'the wiki asked for a captcha')
    throw new WikiRefusal(str(e.code) || 'editfailed', str(e.info) || 'the wiki did not save the edit')
  }
  if (e.nochange === true) return { revid: typeof e.oldrevid === 'number' ? e.oldrevid : 0, title: str(e.title), nochange: true }
  if (typeof e.newrevid !== 'number') throw new WikiUncertain('eqc-bad-edit-receipt')
  return { revid: e.newrevid, title: str(e.title), nochange: false }
}

export function createEditClient(opts: EditClientOptions): EditClient {
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const now = opts.now ?? Date.now
  const spacing = opts.spacingMs ?? 1000
  const timeoutMs = opts.timeoutMs ?? 30_000
  const jar = new Map<string, string>()
  let lastAt = -Infinity
  let csrf: string | null = null
  let who: EditAccount | null = null

  async function send(method: 'GET' | 'POST', params: Record<string, string>): Promise<Json> {
    const wait = lastAt + spacing - now()
    if (wait > 0) await sleep(wait)
    lastAt = now()
    const query = new URLSearchParams({ ...params, format: 'json', formatversion: '2' }).toString()
    const url = method === 'GET' ? `${WIKI_API}?${query}` : WIKI_API
    const headers: Record<string, string> = { 'User-Agent': WIKI_UA }
    if (jar.size > 0) headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ')
    if (method === 'POST') headers['Content-Type'] = 'application/x-www-form-urlencoded'
    const t0 = now()
    const note = (status: number | null, bytes: number): void => recordAppWikiCall({ feature: FEATURE, kind: kindOf(params), url: WIKI_API, status, bytes, ms: now() - t0 })
    let res: Response
    let text: string
    try {
      res = await opts.fetch(url, { method, headers, body: method === 'POST' ? query : undefined, signal: AbortSignal.timeout(timeoutMs) })
      text = await res.text()
    } catch {
      note(null, 0)
      throw new WikiUncertain('eqc-network')
    }
    note(res.status, Buffer.byteLength(text, 'utf8'))
    absorbCookies(jar, res)
    if (res.status === 429 || res.status >= 500) throw new WikiUncertain(`eqc-http-${String(res.status)}`, retryAfter(res))
    let body: Json
    try {
      body = obj(JSON.parse(text))
    } catch {
      throw new WikiUncertain(`eqc-not-json-${String(res.status)}`)
    }
    const err = apiError(body)
    if (err !== null) throw new WikiRefusal(err.code, err.info)
    return body
  }

  async function token(type: 'login' | 'csrf'): Promise<string> {
    const t = str(obj(obj((await send('GET', { action: 'query', meta: 'tokens', type })).query).tokens)[`${type}token`])
    if (t === '') throw new WikiRefusal('eqc-no-token', `the wiki gave no ${type} token`)
    return t
  }

  async function signIn(username: string, password: string): Promise<EditAccount> {
    jar.clear()
    csrf = null
    who = null
    const lgtoken = await token('login')
    const login = obj((await send('POST', { action: 'login', lgname: username, lgpassword: password, lgtoken })).login)
    if (login.result !== 'Success') throw new WikiRefusal('eqc-login-failed', str(login.reason) || str(obj(login.reason).text) || str(login.result) || 'sign-in failed')
    const info = obj(obj((await send('GET', { action: 'query', meta: 'userinfo', uiprop: 'rights|blockinfo' })).query).userinfo)
    if (typeof info.id !== 'number' || info.id === 0 || str(info.name) === '' || 'anon' in info || info.temp === true) throw new WikiRefusal('eqc-login-failed', 'the wiki did not sign this account in')
    if ('blockid' in info) throw new WikiRefusal('blocked', 'this wiki account is blocked')
    const rights = Array.isArray(info.rights) ? info.rights.filter((r): r is string => typeof r === 'string') : []
    who = { id: info.id, name: str(info.name), rights }
    return who
  }

  async function readPage(title: string): Promise<PageRead> {
    // One request: the page by its exact title (no `redirects`), and a title search to catch the same
    // name in other capitals.
    const body = await send('GET', {
      action: 'query',
      prop: 'revisions|info',
      titles: title,
      rvprop: 'ids|timestamp|content',
      rvslots: 'main',
      curtimestamp: '1',
      list: 'search',
      srsearch: title,
      srnamespace: '0',
      srlimit: '10',
      srprop: ''
    })
    return asPageRead(body, title)
  }

  async function edit(req: EditRequest): Promise<EditResult> {
    if (who === null) throw new WikiRefusal('assertuserfailed', 'not signed in')
    csrf ??= await token('csrf')
    const guard: Record<string, string> =
      req.kind === 'create' ? { createonly: '1' } : { nocreate: '1', baserevid: String(req.baserevid), starttimestamp: req.starttimestamp }
    const params = {
      action: 'edit',
      title: req.title,
      text: req.text,
      summary: req.summary,
      ...guard,
      md5: createHash('md5').update(req.text, 'utf8').digest('hex'),
      watchlist: 'nochange',
      assert: 'user',
      assertuser: who.name,
      token: csrf
    }
    // A badtoken stops here like any refusal: the caller asks the player to sign in again.
    return asEditResult(await send('POST', params))
  }

  return {
    signIn,
    account: () => who,
    readPage,
    edit,
    forget: () => {
      jar.clear()
      csrf = null
      who = null
    }
  }
}
