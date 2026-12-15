// The Raid Targets toolbar's "Show mini bosses" switch (owner, 2026-12-15: "mini's should be off and toggle should be
// "show mini bosses""): one remembered word, read once on mount and written on every flip, like the board's other
// remembered choices (the mode, List / Tile, the size). Off by default. What it hides is raidBoard.ts's rule.

import { useState } from 'react'
import { BOSS_MINIS_KEY, parseShowMinis } from './raidBoard'

export function useShowMinis(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => parseShowMinis(localStorage.getItem(BOSS_MINIS_KEY)))
  return [
    on,
    (next) => {
      localStorage.setItem(BOSS_MINIS_KEY, next ? '1' : '0')
      setOn(next)
    }
  ]
}
