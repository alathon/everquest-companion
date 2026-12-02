// spells/useSpellIdsFor.ts - SPELL NAMES TO THE GAME'S IDS, FOR WHAT THE WORKBENCH PLACES (fork #13).
//
// A set's gem holds the spell's id in the player's own spells_us.txt, while a suggestion and the
// Spell Lines list name spells. The macro editor's lookup (`spellIdLookup` with `exact`, the one Fill
// used) answers up to 20 names a call. Ids found are kept for the window, per class list (a row one
// of the classes scribes is preferred), so the palette's clicks need no round trip. A name the file
// does not hold answers null for this reader only: the next mount asks again, so a spell file that
// was missing or replaced (a patch) is read afresh.

import { useEffect, useState } from 'react'

/** The lookup's own bound on `exact` names in one call (shared/macros/spellIds.ts MAX_IDS). */
const PER_CALL = 20

const held = new Map<string, number>()

function keyOf(classes: string, name: string): string {
  return `${classes}|${name}`
}

/** Ids already known (a spell file search row, a learned pick) kept for later lookups. */
export function seedSpellIds(classes: readonly string[], rows: readonly { id: number; name: string }[]): void {
  const ck = classes.join(',')
  for (const r of rows) held.set(keyOf(ck, r.name), r.id)
}

function chunks(names: readonly string[]): string[][] {
  const out: string[][] = []
  for (let i = 0; i < names.length; i += PER_CALL) out.push(names.slice(i, i + PER_CALL))
  return out
}

/** The id of each name for these classes: a number, null when the spell file holds none, undefined until asked. */
export function useSpellIdsFor(names: readonly string[], classes: readonly string[]): (name: string) => number | null | undefined {
  const ck = classes.join(',')
  const [absent, setAbsent] = useState<ReadonlySet<string>>(() => new Set())
  const wanted = names.join('\n')
  useEffect(() => {
    const missing = [...new Set(wanted === '' ? [] : wanted.split('\n'))].filter((n) => !held.has(keyOf(ck, n)) && !absent.has(keyOf(ck, n)))
    if (missing.length === 0) return undefined
    let live = true
    const asked = chunks(missing)
    const classList = ck === '' ? [] : ck.split(',')
    void Promise.all(asked.map((c) => window.eq.spellIdLookup({ text: '', ids: [], exact: c, classes: classList }))).then((replies) => {
      const none: string[] = []
      replies.forEach((r, i) => {
        for (const n of asked[i]) {
          const id = r.idsByName?.[n]
          if (id === undefined) none.push(keyOf(ck, n))
          else held.set(keyOf(ck, n), id)
        }
      })
      if (live) setAbsent((was) => new Set([...was, ...none]))
    })
    return () => {
      live = false
    }
  }, [wanted, ck, absent])
  return (name: string) => held.get(keyOf(ck, name)) ?? (absent.has(keyOf(ck, name)) ? null : undefined)
}
