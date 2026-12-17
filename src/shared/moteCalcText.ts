// moteCalcText.ts — the mote calculator's words, one copy for the Motes section (features/loot/motes) and its overlay
// (overlay/MoteOverlay.tsx). Pure (tests/moteCalc.test.mts).

import { BEYOND_HALF, MOTE_GRADES, type CalcStep, type MoteFamily, type MoteStep, type MoteTarget, type StepHeld } from './moteCalc'

const num = (n: number): string => n.toLocaleString('en-US')
export const plural = (n: number, word: string): string => `${num(n)} ${word}${n === 1 ? '' : 's'}`

export const FAMILY_WORD: Readonly<Record<MoteFamily, string>> = { m: 'mote', f: 'fragment' }
export const MOTE_KINDS: readonly { kind: MoteTarget; label: string }[] = [
  { kind: 'item', label: 'Item' },
  { kind: 'spell', label: 'Spell' },
  { kind: 'disc', label: 'Discipline' }
]

export const VOID_STEP = 'Void-Touched Potential'
export const BEYOND_STEP = 'Void Fragment of the Beyond'

/** `9 Superior motes`, `1 Plain fragment`. */
export const gradeCount = (n: number, fam: MoteFamily, grade: number): string => plural(n, `${MOTE_GRADES[grade]} ${FAMILY_WORD[fam]}`)

/** What a step takes, in a few words. */
export function stepTakes(r: CalcStep, fam: MoteFamily): string {
  if (r.kind === 'mote') return gradeCount(r.count, fam, r.grade)
  if (r.kind === 'copies') return 'Spare copies'
  return `1 ${r.kind === 'void' ? VOID_STEP : BEYOND_STEP}`
}

export const stepName = (r: { from: number }): string => `+${String(r.from)} → +${String(r.from + 1)}`

/** `2 Major, 1 Greater`. */
export const gradeList = (list: readonly { grade: number; n: number }[]): string => list.map((u) => `${num(u.n)} ${MOTE_GRADES[u.grade]}`).join(', ')

/** What the +10 to +11 step needs first. `x`: an item's points on its +10 bar, 0 when it is not there yet. */
export function beyondNote(kind: MoteTarget, x: number): string {
  if (kind !== 'item') return 'No mote does this step.'
  if (x >= BEYOND_HALF) return 'The +10 bar is half full, so it is ready.'
  const now = x > 0 ? ` (now ${num(x)})` : ''
  return `First fill the +10 bar to ${num(BEYOND_HALF)} / ${num(2 * BEYOND_HALF)}${now}. Motes stop at +10: one ${VOID_STEP} is the usual way.`
}

/** What the player's own motes do on a step, when it is more than handing over the ones shown: condensing first, other
 *  grades instead, and a need that differs because theirs leave more or less over. Empty when there is nothing to say. */
export function heldNotes(step: MoteStep, held: StepHeld): string[] {
  const out: string[] = []
  if (held.count !== step.count) {
    const why = held.count < step.count ? 'more is' : 'less is'
    out.push(held.count === 0 ? 'With yours it takes none: what is left over from the step before covers it.' : `With yours it takes ${num(held.count)}: ${why} left over from the step before.`)
  }
  if (held.condense.length > 0) out.push(`First condense ${held.condense.map((c) => `${num(c.n)} ${MOTE_GRADES[c.grade]} into ${num(c.made)} ${MOTE_GRADES[c.grade + 1]}`).join(', then ')}.`)
  if (held.use.some((u) => u.grade !== step.grade)) out.push(`Use ${gradeList(held.use)} of yours.`)
  return out
}
