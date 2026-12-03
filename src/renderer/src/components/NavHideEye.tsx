// NavHideEye.tsx - the eye at a menu row's right end (owner, relayed 2026-12-02: "in the expanded
// view, they can add a tab to IGNORE (eye icon)"). Expanded menu only; the rail has no room.
//
// It sits in the row's right gutter, OUTSIDE the row button (a sibling, absolutely placed), so a
// press never navigates. The gutter is the eye's own column (`--nav-eye-col`, the hideable row's
// right padding), so the eye never crowds the "(beta)" mark or the AA "!", which end before it.
// SIZED LIKE THE ROW (owner, 2026-12-02): `--nav-eye` follows the row's icon, so the Left menu's
// text size moves it too, and `EYE_GAP` keeps it off the menu's edge and off its scrollbar.
// Invisible until the row is hovered or keyboard focused; it stays focusable meanwhile, so Tab
// reaches it and its own focus shows it.
//
// The icon says the row's STATE: an open eye on a shown row (press: hide it), a crossed eye pinned
// on a hidden row kept because its tab is on screen (press: show it again).

import type { JSX } from 'react'
import { Box } from '@mui/material'
import { EYE_GAP } from '@shared/navMenu'
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined'
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined'

/** The class the row wrapper's hover / focus rules key on (`NAV_ROW_WRAP_SX`). */
export const EYE_CLASS = 'eq-nav-eye'

export function NavHideEye({
  label,
  hiddenNow,
  testid,
  onPress
}: {
  label: string
  /** the row is hidden and only kept because its tab is on screen */
  hiddenNow: boolean
  testid: string
  onPress: () => void
}): JSX.Element {
  const words = hiddenNow
    ? `${label} is hidden from the menu (shown while you are on it): show it again`
    : `Hide ${label} from the menu`
  return (
    <Box
      component="button"
      type="button"
      className={EYE_CLASS}
      data-testid={testid}
      data-pinned={hiddenNow ? 'true' : 'false'}
      aria-label={words}
      title={words}
      onClick={onPress}
      sx={{
        position: 'absolute',
        top: 0,
        bottom: 0,
        right: `${String(EYE_GAP)}px`,
        width: 'var(--nav-eye)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 0,
        border: 0,
        bgcolor: 'transparent',
        color: hiddenNow ? 'text.secondary' : 'text.disabled',
        cursor: 'pointer',
        '&:hover': { color: 'text.primary' },
        '& svg': { fontSize: 'var(--nav-eye)' }
      }}
    >
      {hiddenNow ? <VisibilityOffOutlinedIcon /> : <VisibilityOutlinedIcon />}
    </Box>
  )
}
