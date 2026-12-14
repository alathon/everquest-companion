// docMergeStatusLib.mts — doc-merge-status.mts's pure part: find "not merged" status mentions that
// name a branch, look the branch up among the merge commits into main_community, and rewrite the
// mention to the merged wording. No git, no files: the entry feeds it text.
//
// Confidence rule: a mention is rewritten only when exactly one branch name can be read from it
// (the clause before, or an explicit "(branch `x`" right after) AND that branch has exactly one
// "Merge branch 'x' into main_community" commit. Everything else is returned for a person.

export interface MergeInfo {
  hash: string
  date: string
}

/** Branch name -> its merge commits into main_community, newest first (git log order). */
export type MergeMap = Map<string, MergeInfo[]>

/** `git log main_community --merges --format=%h%x09%cs%x09%s` -> MergeMap. */
export function parseMerges(logText: string): MergeMap {
  const map: MergeMap = new Map()
  for (const row of logText.split('\n')) {
    const [hash, date, subject] = row.split('\t')
    const m = /^Merge branch '([^']+)' into main_community\b/.exec(subject ?? '')
    if (!hash || !date || !m) continue
    const list = map.get(m[1]) ?? []
    list.push({ hash, date })
    map.set(m[1], list)
  }
  return map
}

export type Outcome =
  | { kind: 'fixed'; branch: string; merge: MergeInfo }
  | { kind: 'not-merged'; branch: string }
  | { kind: 'person'; reason: string }

export interface Mention {
  start: number
  end: number
  outcome: Outcome
}

const STATUS = /\b(?:not merged|unmerged)\b/gi
// "on `x`", "branch `x`", "on branch `x`", or a bare hyphenated name ("branch aa-combo-ranks").
// "off `x`" is the base a branch was cut from, never the branch.
const BRANCH_REF = /\b(on|off|branch)\s+(?:branch\s+)?(?:`([^`\s]+)`|([a-z0-9]+(?:-[a-z0-9]+)+))/gi
const WINDOW_BEFORE = 100
const WINDOW_AFTER = 60

function names(text: string): string[] {
  const found = new Set<string>()
  for (const m of text.matchAll(BRANCH_REF)) {
    if (m[1].toLowerCase() === 'off') continue
    found.add((m[2] ?? m[3]).replace(/[.,;:)]+$/, ''))
  }
  return [...found]
}

/** The branch a "not merged" mention is about: an explicit "(branch `x`" right after it wins,
 *  else the one branch named in the clause before it. */
function branchOf(line: string, start: number, end: number, floor: number): { branch?: string; reason?: string } {
  const after = line.slice(end, end + WINDOW_AFTER).split('|')[0]
  const direct = /^[^`(]{0,3}\((?:same )?branch\s+`?([^`\s)]+)`?/i.exec(after)
  if (direct) return { branch: direct[1].replace(/[.,;:]+$/, '') }
  const before = line.slice(Math.max(floor, start - WINDOW_BEFORE), start)
  const cell = before.slice(before.lastIndexOf('|') + 1)
  const found = names(cell)
  if (found.length === 1) return { branch: found[0] }
  if (found.length > 1) return { reason: `several branches named (${found.join(', ')})` }
  return { reason: 'no branch named next to it' }
}

export function mergedWording(info: MergeInfo): string {
  return `merged ${info.date} in ${info.hash}`
}

/** Every status mention in one line, in order, with what to do about it. */
export function findMentions(line: string, merges: MergeMap): Mention[] {
  const out: Mention[] = []
  let floor = 0
  for (const m of line.matchAll(STATUS)) {
    const start = m.index!
    const end = start + m[0].length
    const { branch, reason } = branchOf(line, start, end, floor)
    floor = end
    if (!branch) {
      out.push({ start, end, outcome: { kind: 'person', reason: reason! } })
      continue
    }
    const list = merges.get(branch)
    if (!list) out.push({ start, end, outcome: { kind: 'not-merged', branch } })
    else if (list.length > 1) {
      out.push({ start, end, outcome: { kind: 'person', reason: `branch ${branch} has ${list.length} merge commits (${list.map((x) => x.hash).join(', ')})` } })
    } else out.push({ start, end, outcome: { kind: 'fixed', branch, merge: list[0] } })
  }
  return out
}

/** The line with every `fixed` mention replaced; the capital of "Not merged" is kept. */
export function rewriteLine(line: string, mentions: Mention[]): string {
  let out = line
  for (const m of [...mentions].reverse()) {
    if (m.outcome.kind !== 'fixed') continue
    let text = mergedWording(m.outcome.merge)
    if (/^[A-Z]/.test(line.slice(m.start, m.end))) text = text[0].toUpperCase() + text.slice(1)
    out = out.slice(0, m.start) + text + out.slice(m.end)
  }
  return out
}
