// lib/GameCommand.tsx: THE look of a game command in running text (owner, 2026-12-05: "The /who
// should be somehow different so they can easily see it's a command in all the text"). A small
// monospace chip on the app's one tag chip (TagChip), so a command reads as a thing to type, not as
// prose. A click copies it (copyText: the main-process clipboard) to paste into the game's chat; the
// hover says so, and says "Copied" for a moment after, the CopyButton idiom (no toast).
//
// Before this the app wrote commands three ways: plain words ("Type /who."), a bare <code> (the
// Achievements, Factions, Maps, Mobs and Leveling hints) and local monospace spans (the Pets tab's
// `Cmd`). New text uses this; the rest move to it as their tabs are touched (rule 21).

import { useEffect, useState, type JSX } from 'react'
import { copyText } from './clipboard'
import { TagChip } from './TagChip'
import { Tooltip } from './Tooltip'

export function GameCommand({ cmd, testId = 'game-command' }: { cmd: string; testId?: string }): JSX.Element {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(false), 1500)
    return () => clearTimeout(t)
  }, [done])
  return (
    <Tooltip title={done ? 'Copied' : 'Type this in game. Click to copy it.'}>
      <TagChip
        component="span"
        variant="outlined"
        color={done ? 'success' : 'default'}
        label={cmd}
        data-testid={testId}
        onClick={() => void copyText(cmd).then(setDone)}
        sx={{ mx: 0.25, verticalAlign: 'baseline', color: done ? undefined : 'text.primary', '& .MuiChip-label': { fontFamily: 'monospace' } }}
      />
    </Tooltip>
  )
}
