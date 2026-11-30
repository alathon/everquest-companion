// shared/wikiPublish.ts — Publish to wiki from the Gaps tab (owner, 2026-11-29: "8 with the review";
// plans/2026-11-29-gaps-publish.md). Pure: what a fresh page read plus the row's draft may become
// (a new page, an update that only fills empty template fields, or nothing, with the reason), the
// line diff the review shows, and the words for the wiki's refusals. main/wikiEdit/ sends; the
// renderer's PublishDialog shows. Gaps text is structure and the player's measurements only (the
// wiki's rule that page prose is written by people), and nothing here adds words to a page.

import { mergeMobPage } from './gapPageMerge'
import { hasMobTemplate } from './wikiTemplates'

/** How a row may publish: a new page only, or a mob/merchant page (new, or its empty fields filled). */
export type PublishMode = 'create' | 'mob'

/** The page as the wiki has it right now, read without following a redirect. */
export type PageRead =
  | { exists: false; title: string; starttimestamp: string; otherCase?: string }
  | { exists: true; title: string; revid: number; timestamp: string; starttimestamp: string; text: string; redirectTo?: string }

/** What a publish would do to the page. */
export type PublishPlan =
  | { kind: 'create'; title: string; text: string; summary: string }
  | { kind: 'update'; title: string; text: string; oldText: string; filled: string[]; summary: string }
  | { kind: 'refuse'; title: string; reason: string }

/** The edit summary, short and true: where the text came from, nothing more. */
const VIA = 'from in-game observations, via EQ Legends Companion'

/** MediaWiki stores text with `\n` line ends and no trailing whitespace. */
export const savedForm = (s: string): string => s.replace(/\r\n?/g, '\n').trimEnd()

/** What publishing the row's draft over this read would do. */
export function planPublish(read: PageRead, draft: string, mode: PublishMode): PublishPlan {
  const title = read.title
  const text = savedForm(draft)
  if (text === '') return { kind: 'refuse', title, reason: 'The app has no page text for this row.' }
  if (!read.exists) {
    if (read.otherCase !== undefined) return { kind: 'refuse', title, reason: `The wiki has a page named ${read.otherCase} (other capitals). Open that page instead of making a second one.` }
    return { kind: 'create', title, text, summary: `New page ${VIA}` }
  }
  if (read.redirectTo !== undefined) return { kind: 'refuse', title, reason: `${title} is a redirect to ${read.redirectTo}. The app does not publish over a redirect.` }
  if (mode === 'create') return { kind: 'refuse', title, reason: `The wiki already has a page named ${title}. Publishing makes new pages only for this row: use Copy and Edit page.` }
  if (!hasMobTemplate(read.text)) return { kind: 'refuse', title, reason: `${title} is free text with no mob box, so the app cannot fill it safely. Use Copy and Edit page.` }
  const merge = mergeMobPage(read.text, text)
  if (merge.filled.length === 0) return { kind: 'refuse', title, reason: 'Nothing to add: every field your log has is already filled on the page.' }
  return { kind: 'update', title, text: savedForm(merge.text), oldText: read.text, filled: merge.filled, summary: `Filled empty fields (${merge.filled.join(', ')}) ${VIA}` }
}

/** The target of `#REDIRECT [[Target]]` at the top of a page, or undefined. */
export function redirectTarget(text: string): string | undefined {
  const m = /^\s*#REDIRECT\s*:?\s*\[\[([^\]|#]+)/i.exec(text)
  return m === null ? undefined : m[1].trim()
}

export interface DiffLine {
  op: 'same' | 'add' | 'del'
  text: string
}

/** Past this many lines on both sides the table would be large: the diff falls back to all-old, all-new. */
const DIFF_CELLS = 4_000_000

/** A line diff (longest common subsequence) of the page before and after. */
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = savedForm(before).split('\n')
  const b = savedForm(after).split('\n')
  if (a.length * b.length > DIFF_CELLS) return [...a.map((text) => ({ op: 'del' as const, text })), ...b.map((text) => ({ op: 'add' as const, text }))]
  // lcs[i][j]: the common run of a[i..] and b[j..].
  const lcs: Uint32Array[] = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
  }
  const out: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      out.push({ op: 'same', text: a[i++] })
      j++
    } else if (i < a.length && (j >= b.length || lcs[i + 1][j] >= lcs[i][j + 1])) out.push({ op: 'del', text: a[i++] })
    else out.push({ op: 'add', text: b[j++] })
  }
  return out
}

/** A diff line as the review shows it: a change, kept context, or a fold of unchanged lines. */
export type ShownLine = DiffLine | { op: 'fold'; text: string }

/** Unchanged runs keep this many lines beside a change; the rest folds to one line. */
const CONTEXT = 3

/** The diff with long unchanged runs folded, so the review shows the changes and their neighbours. */
export function foldDiff(lines: readonly DiffLine[]): ShownLine[] {
  const out: ShownLine[] = []
  let i = 0
  while (i < lines.length) {
    if (lines[i].op !== 'same') {
      out.push(lines[i++])
      continue
    }
    let j = i
    while (j < lines.length && lines[j].op === 'same') j++
    const head = i === 0 ? 0 : CONTEXT
    const tail = j === lines.length ? 0 : CONTEXT
    if (j - i > head + tail + 1) out.push(...lines.slice(i, i + head), { op: 'fold', text: `… ${String(j - i - head - tail)} unchanged lines …` }, ...lines.slice(j - tail, j))
    else out.push(...lines.slice(i, j))
    i = j
  }
  return out
}

/** The Bot password grants Publish needs, by the names Special:BotPasswords shows them. */
export const GRANT_EDIT = 'Edit existing pages'
export const GRANT_CREATE = 'Create, edit, and move pages'
export const BOT_PASSWORDS_URL = 'https://eqlwiki.com/Special:BotPasswords'

/** What the signed-in account's rights lack for Publish, in words; null when it has both. */
export function missingGrantWords(rights: readonly string[]): string | null {
  const missing = [...(rights.includes('edit') ? [] : [GRANT_EDIT]), ...(rights.includes('createpage') ? [] : [GRANT_CREATE])]
  if (missing.length === 0) return null
  return `Your Bot password cannot ${rights.includes('edit') ? 'create pages' : 'edit pages'} yet. On Special:BotPasswords, tick ${missing.map((g) => `"${g}"`).join(' and ')}, save, then sign in again.`
}

/** The wiki's refusal of an edit, in words. Nothing was published in any of these. */
export function editRefusalWords(code: string, title: string): string {
  const words: Record<string, string> = {
    editconflict: `Someone edited ${title} after your review. Review again to see their change.`,
    articleexists: `Someone created ${title} after your review. Review again.`,
    missingtitle: `${title} was deleted after your review.`,
    pagedeleted: `${title} was deleted after your review.`,
    protectedpage: `${title} is protected: your account cannot edit it.`,
    protectedtitle: `The title ${title} is protected: your account cannot create it.`,
    cascadeprotected: `${title} is protected: your account cannot edit it.`,
    permissiondenied: `Your wiki account may not make this edit. On Special:BotPasswords, check "${GRANT_EDIT}" and "${GRANT_CREATE}" are ticked.`,
    badtoken: 'Your wiki sign-in lapsed. Sign in again, then review again.',
    assertuserfailed: 'Your wiki sign-in lapsed. Sign in again, then review again.',
    assertnameduserfailed: 'You are signed in as another wiki account now. Sign in again, then review again.',
    captcha: "The wiki asked for a CAPTCHA, which the app cannot answer. Publish this one from the wiki's own editor (Copy, then Edit page).",
    ratelimited: 'The wiki says you are editing too fast. Wait a few minutes, then review again.',
    blocked: 'This wiki account is blocked.',
    autoblocked: 'This wiki account is blocked.',
    readonly: 'The wiki is read-only right now. Try again later.',
    spamblacklist: "The wiki's spam filter stopped this edit."
  }
  const said = words[code] ?? (code.startsWith('abusefilter') ? "The wiki's edit filter stopped this edit." : `The wiki refused the edit (${code}).`)
  return `Nothing was published. ${said}`
}

// ---- what main tells the renderer ----

export interface WikiPublishStatus {
  /** A Bot password is saved (Preferences, the loot-to-the-wiki card). */
  hasSavedPassword: boolean
  /** The wiki account this app session signed in as for publishing, or '' when not signed in. */
  signedInAs: string
}

export type WikiSignInReply = { ok: true; account: string } | { ok: false; message: string }

/** `needsSignIn`: the session lapsed or the saved Bot password changed, so the dialog goes back to Sign in. */
export type WikiReviewReply = { ok: true; ticket: string; account: string; plan: PublishPlan; read: PageRead } | { ok: false; message: string; needsSignIn?: boolean }

export type WikiPublishReply =
  | { ok: true; title: string; revid: number; nochange: boolean; message: string }
  | { ok: false; message: string; reviewAgain: boolean }
