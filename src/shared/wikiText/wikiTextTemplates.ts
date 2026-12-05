// wikiText/wikiTextTemplates.ts — what an eqlwiki template becomes when its page's text is shown in the app
// (wikiTextPrepass.ts calls it, innermost template first). The wiki draws a template from a page the app
// does not hold, so each one here is turned into plain wikitext by hand, measured on the cached quest
// pages (2026-12-05): a word or line for those that say something (experience, item lore, a location, a
// reward set, "Main article"), and NOTHING for the rest (era banners, maintenance tags, checkbox frames,
// icons, navigation boxes): never the raw `{{...}}`.

/** `{{:UNKNOWN}}`-style boxes an editor left where the item is not yet known (questPage.ts's list). */
const PLACEHOLDER = /^(unknown|none|n\/?a|tbd)$/i

/** A template's arguments, split at the top-level `|` (a link's `[[a|b]]` stays whole). */
export function splitTemplateArgs(inner: string): string[] {
  const out: string[] = []
  let depth = 0
  let from = 0
  for (let i = 0; i < inner.length; i++) {
    const two = inner.slice(i, i + 2)
    if (two === '[[') {
      depth++
      i++
    } else if (two === ']]') {
      depth = Math.max(0, depth - 1)
      i++
    } else if (inner[i] === '|' && depth === 0) {
      out.push(inner.slice(from, i))
      from = i + 1
    }
  }
  out.push(inner.slice(from))
  return out
}

interface Args {
  /** positional, trimmed, in order (the name is not one of them) */
  pos: string[]
  /** `key=value`, key lower case and trimmed, value trimmed */
  named: Map<string, string>
}

function readArgs(parts: readonly string[]): Args {
  const pos: string[] = []
  const named = new Map<string, string>()
  for (const p of parts) {
    const eq = p.indexOf('=')
    const key = eq > 0 ? p.slice(0, eq).trim() : ''
    if (key !== '' && !key.includes('[[') && /^[\w -]+$/.test(key)) named.set(key.toLowerCase(), p.slice(eq + 1).trim())
    else pos.push(p.trim())
  }
  return { pos, named }
}

/** A template name as the wiki matches it: case, `_` and runs of spaces folded. */
export function templateKey(name: string): string {
  return name.replace(/_/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()
}

const linkTo = (page: string): string => (PLACEHOLDER.test(page) || page === '' ? page : `[[${page}]]`)
const italic = (s: string): string => (s === '' ? '' : `''${s}''`)
const block = (lines: readonly string[]): string => (lines.length === 0 ? '' : `\n\n${lines.join('\n')}\n\n`)

/** `{{Simple Quest|...}}`, the small quest infobox: the screen shows its header facts in its own words,
 *  so only what it says beyond them stays: the reward, the turn-ins in order, the dialogue. */
function simpleQuest(a: Args): string {
  const out: string[] = []
  const reward = a.named.get('reward') ?? ''
  if (reward !== '') out.push('== Reward ==', `* ${reward.includes('[[') ? reward : linkTo(reward)}`)
  const turnIns = [...a.named.entries()]
    .filter(([k, v]) => /^turn-in( \d+)?$/.test(k) && v !== '')
    .sort(([x], [y]) => Number(x.slice(8) || '1') - Number(y.slice(8) || '1'))
  if (turnIns.length > 0) out.push('== Turn-ins ==', ...turnIns.map(([, v]) => `# ${v.replace(/\n+/g, ' ')}`))
  const dialogue = a.named.get('dialogue') ?? ''
  if (dialogue !== '' && !PLACEHOLDER.test(dialogue)) out.push('== Dialogue ==', dialogue)
  return block(out)
}

/** `{{Loc|Zone|y, x|label}}`: the numbers (and the label when there is one). */
function loc(a: Args): string {
  const at = a.pos[1] ?? ''
  const label = a.pos[2] ?? ''
  return label === '' ? ` ${at} ` : ` ${label} (${at}) `
}

/** `{{#lsth:Page|Section}}`: another page's section, which the app does not hold: a pointer to it. */
function sectionOf(page: string, a: Args): string {
  const section = a.pos[0] ?? ''
  return italic(`See ${linkTo(page.trim())}${section === '' ? '' : `: ${section}`}`)
}

type Make = (a: Args) => string

const EXP: Make = () => italic('You gain experience!!')

/** The templates that say something; any other template says nothing. */
const MAKERS: ReadonlyMap<string, Make> = new Map<string, Make>([
  ['exp', EXP],
  ['yougainexperience', EXP],
  ['experience', EXP],
  ['item lore', (a) => italic(a.pos[0] ?? '')],
  ['loc', loc],
  ['gear set', (a) => block(a.pos.filter((p) => p !== '').map((p) => `* ${linkTo(p)}`))],
  ['main', (a) => italic(`Main article: ${a.pos.filter((p) => p !== '').map(linkTo).join(', ')}`)],
  ['disambig3', (a) => italic(`See also: ${a.pos.join(', ')}`)],
  ['simple quest', simpleQuest]
])

/**
 * One template's wikitext, its own inner templates already expanded. `inner` is what sits between the
 * braces. `{{:Page}}` (a page shown inside this one: an item box) is a link to that page; `{{X Short}}`
 * (an era pill in a table) is the era's word.
 */
export function expandTemplate(inner: string): string {
  const parts = splitTemplateArgs(inner)
  const name = (parts[0] ?? '').trim()
  const args = readArgs(parts.slice(1))
  if (name.startsWith(':')) return linkTo(name.slice(1).trim().replace(/_/g, ' '))
  const fn = /^#(lsth?|section-h|section)\s*:(.*)$/i.exec(name)
  if (fn !== null) return sectionOf(fn[2], args)
  const key = templateKey(name)
  const short = / short$/.exec(key)
  if (short !== null) return name.trim().slice(0, -' short'.length).trim()
  return MAKERS.get(key)?.(args) ?? ''
}
