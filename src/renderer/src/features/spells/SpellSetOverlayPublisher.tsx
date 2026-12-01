// spells/SpellSetOverlayPublisher.tsx - the Spell set overlay's publisher (owner, 2026-11-29, fork
// #13, beta). It renders nothing: it takes the Spell sets tab's classes (the Loadout pin) and hands
// them to the feed, which reads the tab's level, Undead box and group the way the tab does
// (useSpellSetSuggestInputs.ts). AppCelebrations mounts it only while the overlay is open, on any tab.

import type { JSX } from 'react'
import { useLoadoutClasses } from './LoadoutClasses'
import { useLinesPicks } from './spellLinesPicks'
import { useSpellSetOverlayFeed } from './useSpellSetOverlayFeed'

function Feed(): null {
  useSpellSetOverlayFeed(useLoadoutClasses().combo.resolved)
  return null
}

export default function SpellSetOverlayPublisher(): JSX.Element {
  const { classesRev } = useLinesPicks()
  // A class change on the tab remounts the feed, which reads the stored pin again.
  return <Feed key={classesRev} />
}
