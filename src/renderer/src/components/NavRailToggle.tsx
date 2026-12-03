// NavRailToggle.tsx - the sidebar's collapse button, in the title bar left of the app's name (owner,
// 2026-12-02: the top is OK, but "is there a way it doesn't have to take up an entire row itself?").
// One place in both modes, above the rail's column of icons, and no sidebar height at all.
//
// It reads and writes `eq.nav.rail` through `useBoolPref`, the same subscription NavDrawer reads,
// so the drawer follows the press with no prop threaded through App. It opts out of the title bar's
// drag region like every other control there (`data-no-drag` + `no-drag`), and its tooltip is a
// portal, which `isDragSurfaceDoubleClick` already keeps off the maximize handler.

import type { JSX } from 'react'
import { IconButton } from '@mui/material'
import KeyboardDoubleArrowLeftIcon from '@mui/icons-material/KeyboardDoubleArrowLeft'
import KeyboardDoubleArrowRightIcon from '@mui/icons-material/KeyboardDoubleArrowRight'
import { NAV_ID, NAV_RAIL_DEFAULT, NAV_RAIL_KEY, railToggleLabel } from '@shared/navRail'
import { useBoolPref } from '../features/combat/useCombatPrefs'
import { Tooltip } from '../lib/Tooltip'

export default function NavRailToggle(): JSX.Element {
  const [rail, setRail] = useBoolPref(NAV_RAIL_KEY, NAV_RAIL_DEFAULT)
  const label = railToggleLabel(rail)
  return (
    <Tooltip title={label} placement="bottom-start" enterDelay={300}>
      <IconButton
        size="small"
        data-no-drag
        data-testid="nav-rail-toggle"
        aria-label={label}
        aria-expanded={!rail}
        aria-controls={NAV_ID}
        onClick={() => setRail(!rail)}
        sx={{ WebkitAppRegion: 'no-drag', p: 0.25, ml: -0.25, color: 'text.secondary' }}
      >
        {rail ? <KeyboardDoubleArrowRightIcon fontSize="small" /> : <KeyboardDoubleArrowLeftIcon fontSize="small" />}
      </IconButton>
    </Tooltip>
  )
}
