// lib/PlaceChips.tsx — THE PLACE CHIPS: `Open world`, `Dungeon Crawl`, `Instance`, `Raid` after a source line or a
// "You looted it" line (owner, 2026-12-15: "find a way to make it obvious if it's open world or raid specific loot").
// The words and hovers are shared/lootPlace.ts's; which places a mob or a loot has is the caller's. MUI-free pills in
// the item card's own vocabulary (SpellCard's era pill shape), so the same chip sits in a MUI hover and a plain card.
// Nothing is drawn when no place is known. A mob only the wiki's zone places reads `Open world ?`, dashed: a guess, said as
// one (owner, 2026-12-16: "say [open world ?] perhaps?").

import type { JSX } from 'react'
import { OPEN_GUESS_LABEL, PLACE_LABEL, PLACE_ORDER, placeTitle, type DropPlace } from '@shared/lootPlace'

/** Identity hues, not verdicts (so not the good / bad tokens): a raid stands out, the open world is quiet. */
const PLACE_COLOR: Readonly<Record<DropPlace, string>> = {
  open: '#a8b0c6',
  crawl: '#7fb8d8',
  instance: '#a8b0c6',
  raid: '#c9a0e8'
}

const pill = (color: string, gap: number, guess: boolean): React.CSSProperties => ({
  color,
  border: `1px ${guess ? 'dashed' : 'solid'} ${color}66`,
  borderRadius: 3,
  fontSize: 9,
  lineHeight: 1.4,
  padding: '0 3px',
  marginLeft: gap,
  whiteSpace: 'nowrap',
  verticalAlign: 'middle'
})

/** One chip per place, in `PLACE_ORDER`; `titles` overrides a place's hover (a raid's tiers, the evidence). `gap`: px before each chip (0 in a row that spaces its own). `openGuess`: the open world is only the wiki's word (shared/mobPlace.ts). */
export function PlaceChips({ places, titles = {}, gap = 4, openGuess = false }: { places: readonly DropPlace[]; titles?: Partial<Record<DropPlace, string>>; gap?: number; openGuess?: boolean | undefined }): JSX.Element | null {
  const shown = PLACE_ORDER.filter((p) => places.includes(p))
  if (shown.length === 0) return null
  return (
    <>
      {shown.map((p) => {
        const guess = openGuess && p === 'open'
        return (
          <span key={p} data-testid="place-chip" data-place={p} data-guess={guess ? 'true' : undefined} title={titles[p] ?? placeTitle(p)} style={pill(PLACE_COLOR[p], gap, guess)}>
            {guess ? OPEN_GUESS_LABEL : PLACE_LABEL[p]}
          </span>
        )
      })}
    </>
  )
}
