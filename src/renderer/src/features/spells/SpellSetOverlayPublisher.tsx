// spells/SpellSetOverlayPublisher.tsx - the Spell set overlay's publisher (owner, 2026-11-29, fork
// #13, beta). It renders nothing: it takes the Spells > Lines tab's classes (the Loadout pin) and
// level (spellLinesPicks.ts, else the log's), and the tab's Undead box, and hands them to the feed. AppCelebrations mounts it
// only while the overlay is open, on any tab.

import type { JSX } from 'react'
import type { CharacterSnap } from '@shared/characterTypes'
import { levelCapNow } from '@shared/eraScope'
import { useModule } from '../../lib/useModule'
import { useLevelUnlocks } from '../leveling/useLevelUnlocks'
import { useLoadoutClasses } from './LoadoutClasses'
import { useLinesPicks } from './spellLinesPicks'
import { useSpellSetOverlayFeed } from './useSpellSetOverlayFeed'

function Feed({ typed, undead }: { typed: number | null; undead: boolean }): null {
  const data = useLevelUnlocks()
  const classes = useLoadoutClasses().combo.resolved
  const who = useModule<CharacterSnap>('character')
  const cap = levelCapNow()
  // The Lines tab's own level rule: the typed level, else the log's, else the cap.
  const level = Math.min(typed ?? who?.level?.level ?? cap, cap)
  useSpellSetOverlayFeed(data, classes, level, { cap, undead })
  return null
}

export default function SpellSetOverlayPublisher(): JSX.Element {
  const { typed, classesRev, undead } = useLinesPicks()
  // A class change on the tab remounts the feed, which reads the stored pin again.
  return <Feed key={classesRev} typed={typed} undead={undead} />
}
