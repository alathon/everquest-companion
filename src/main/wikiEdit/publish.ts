// wikiEdit/publish.ts — Publish to wiki's steps, Electron-free (plans/2026-11-29-gaps-publish.md):
// sign in (rights checked), review (a fresh read and the plan, kept as a ticket), publish (only the
// reviewed text, against the reviewed revision). service.ts wires it to the saved Bot password.
//
// A review is good for one publish of exactly its text, by the account that reviewed it, within
// REVIEW_KEEP_MS; anything else asks for a new review. An edit whose answer was lost is checked by
// reading the page again, never by sending it again.

import { savedForm, editRefusalWords, missingGrantWords, planPublish, type PublishMode, type PublishPlan, type PageRead, type WikiPublishReply, type WikiReviewReply, type WikiSignInReply } from '../../shared/wikiPublish'
import { WikiRefusal, WikiUncertain } from '../dropObs/client'
import type { EditClient, EditResult } from './client'

/** A review older than this is read again before it can publish. */
export const REVIEW_KEEP_MS = 30 * 60 * 1000

export interface Credentials {
  username: string
  password: string
}

interface Ticket {
  id: string
  account: string
  username: string
  plan: Extract<PublishPlan, { kind: 'create' | 'update' }>
  read: PageRead
  at: number
}

export interface PublishDeps {
  client: EditClient
  credentials: () => Promise<Credentials | null>
  now?: () => number
}

const codeOf = (e: unknown): string => (e instanceof WikiRefusal || e instanceof WikiUncertain ? e.code : 'eqc-error')
const unreachable = (code: string): boolean => code.startsWith('eqc-network') || code.startsWith('eqc-http') || code.startsWith('eqc-not-json')

function signInWords(code: string): string {
  if (code === 'eqc-login-failed') return 'The wiki did not accept the saved Bot password. Check it under Preferences, Loot to the wiki.'
  if (code === 'blocked') return 'This wiki account is blocked.'
  if (unreachable(code)) return 'Could not reach the wiki. Check your internet connection and try again.'
  return `Sign-in failed (${code}).`
}

export function createPublisher(deps: PublishDeps): {
  signIn(): Promise<WikiSignInReply>
  signedInAs(): string
  review(title: string, draft: string, mode: PublishMode): Promise<WikiReviewReply>
  publish(ticket: string, text: string): Promise<WikiPublishReply>
  forget(): void
} {
  const now = deps.now ?? Date.now
  const client = deps.client
  let username = ''
  let ticket: Ticket | null = null
  let seq = 0

  async function signIn(): Promise<WikiSignInReply> {
    const creds = await deps.credentials()
    if (creds === null) return { ok: false, message: 'Save a Bot password under Preferences, Loot to the wiki, first.' }
    ticket = null
    try {
      const account = await client.signIn(creds.username, creds.password)
      const missing = missingGrantWords(account.rights)
      if (missing !== null) {
        client.forget()
        return { ok: false, message: missing }
      }
      username = creds.username
      return { ok: true, account: account.name }
    } catch (e) {
      client.forget()
      return { ok: false, message: signInWords(codeOf(e)) }
    }
  }

  /** The session is still the saved Bot password's: a change in Preferences signs it out. */
  async function sessionAccount(): Promise<string | null> {
    const who = client.account()
    const creds = await deps.credentials()
    if (who === null || creds?.username !== username) {
      client.forget()
      return null
    }
    return who.name
  }

  async function review(title: string, draft: string, mode: PublishMode): Promise<WikiReviewReply> {
    ticket = null
    const account = await sessionAccount()
    if (account === null) return { ok: false, needsSignIn: true, message: 'Sign in again: the wiki session ended or the saved Bot password changed.' }
    let read: PageRead
    try {
      read = await client.readPage(title)
    } catch (e) {
      const code = codeOf(e)
      return { ok: false, message: unreachable(code) ? 'Could not read the page from the wiki. Try again in a moment.' : `The wiki would not give the page (${code}).` }
    }
    const plan = planPublish(read, draft, mode)
    if (plan.kind === 'refuse') return { ok: true, ticket: '', account, plan, read }
    ticket = { id: `r${String(++seq)}`, account, username, plan, read, at: now() }
    return { ok: true, ticket: ticket.id, account, plan, read }
  }

  /** The edit's answer was lost: the page read again says whether the text is there. */
  async function checkLanded(t: Ticket): Promise<WikiPublishReply> {
    try {
      const read = await client.readPage(t.plan.title)
      if (read.exists && savedForm(read.text) === t.plan.text) return { ok: true, title: read.title, revid: read.revid, nochange: false, message: `The wiki was slow to answer, but ${read.title} now has your text (revision ${String(read.revid)}).` }
      return { ok: false, reviewAgain: true, message: 'The wiki did not answer, and the page does not show your change, so it was not published. Review again to try once more.' }
    } catch {
      return { ok: false, reviewAgain: false, message: 'The wiki did not answer and the page could not be checked. Open the page to see whether your change is there before you try again.' }
    }
  }

  /** Why this ticket may not publish this text now, or null when it may. */
  async function staleReason(t: Ticket | null, id: string, text: string): Promise<string | null> {
    if (t?.id !== id || id === '') return 'This review is no longer current. Review again.'
    if (savedForm(text) !== t.plan.text) return 'The page text changed since your review. Review again.'
    if (now() - t.at > REVIEW_KEEP_MS) return 'Your review is more than 30 minutes old. Review again.'
    const account = await sessionAccount()
    if (account !== t.account || username !== t.username) return 'The wiki account changed since your review. Sign in and review again.'
    return null
  }

  /** The edit the ticket stands for: createonly for a new page, pinned to the reviewed revision for an update. */
  function sendEdit({ plan, read }: Ticket): Promise<EditResult> {
    if (plan.kind === 'create' || !read.exists) return client.edit({ kind: 'create', title: plan.title, text: plan.text, summary: plan.summary })
    return client.edit({ kind: 'update', title: plan.title, text: plan.text, summary: plan.summary, baserevid: read.revid, basetimestamp: read.timestamp, starttimestamp: read.starttimestamp })
  }

  async function publish(id: string, text: string): Promise<WikiPublishReply> {
    const t = ticket
    const stale = await staleReason(t, id, text)
    if (stale !== null || t === null) return { ok: false, reviewAgain: true, message: stale ?? 'Review again.' }
    // One publish per review, whatever the answer.
    ticket = null
    try {
      const r = await sendEdit(t)
      const title = r.title || t.plan.title
      if (r.nochange) return { ok: true, title, revid: r.revid, nochange: true, message: `${title} already had this text: nothing changed.` }
      return { ok: true, title, revid: r.revid, nochange: false, message: `Published ${title} (revision ${String(r.revid)}).` }
    } catch (e) {
      if (e instanceof WikiUncertain) return checkLanded(t)
      const code = codeOf(e)
      if (code === 'badtoken' || code === 'assertuserfailed' || code === 'assertnameduserfailed') client.forget()
      return { ok: false, reviewAgain: true, message: editRefusalWords(code, t.plan.title) }
    }
  }

  return {
    signIn,
    signedInAs: () => client.account()?.name ?? '',
    review,
    publish,
    forget: () => {
      ticket = null
      username = ''
      client.forget()
    }
  }
}
