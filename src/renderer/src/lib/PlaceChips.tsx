// lib/PlaceChips.tsx — THE PLACE CHIPS: `Open world`, `Dungeon Crawl`, `Instance`, `Raid` after a source line or a
// "You looted it" line (owner, 2026-12-15: "find a way to make it obvious if it's open world or raid specific loot").
// The words and hovers are shared/lootPlace.ts's; which places a mob or a loot has is the caller's. MUI-free pills in
// the item card's own vocabulary (SpellCard's era pill shape), so the same chip sits in a MUI hover and a plain card.
// Nothing is drawn when no place is known: never a guess.

import type { JSX } from 'react'
import { PLACE_LABEL, PLACE_ORDER, placeTitle, type DropPlace } from '@shared/lootPlace'

/** Identity hues, not verdicts (so not the good / bad tokens): a raid stands out, the open world is quiet. */
const PLACE_COLOR: Readonly<Record<DropPlace, string>> = {
  open: '#a8b0c6',
  crawl: '#7fb8d8',
  instance: '#a8b0c6',
  raid: '#c9a0e8'
}

const pill = (color: string, gap: number): React.CSSProperties => ({
  color,
  border: `1px solid ${color}66`,
  borderRadius: 3,
  fontSize: 9,
  lineHeight: 1.4,
  padding: '0 3px',
  marginLeft: gap,
  whiteSpace: 'nowrap',
  verticalAlign: 'middle'
})

/** One chip per place, in `PLACE_ORDER`; `titles` overrides a place's hover (a raid's tiers, the evidence). `gap`: px before each chip (0 in a row that spaces its own). */
export function PlaceChips({ places, titles = {}, gap = 4 }: { places: readonly DropPlace[]; titles?: Partial<Record<DropPlace, string>>; gap?: number }): JSX.Element | null {
  const shown = PLACE_ORDER.filter((p) => places.includes(p))
  if (shown.length === 0) return null
  return (
    <>
      {shown.map((p) => (
        <span key={p} data-testid="place-chip" data-place={p} title={titles[p] ?? placeTitle(p)} style={pill(PLACE_COLOR[p], gap)}>
          {PLACE_LABEL[p]}
        </span>
      ))}
    </>
  )
}
