// NavHiddenFoot.tsx - "Show hidden (N)" at the menu's foot (owner, relayed 2026-12-02: "to get it
// back maybe a button or preference somewhere that lets them show them"). Nothing at all while no
// tab is hidden. A quiet one-line text button expanded, a crossed-eye icon in the rail; both open
// the same short menu: each hidden tab with its icon (a press shows it again), then "Show all".
// Preferences > Appearance > Left menu writes the same list.

import { type JSX, useState } from 'react'
import { Box, Divider, ListItemIcon, ListItemText, Menu, MenuItem } from '@mui/material'
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined'
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined'
import { hiddenRows } from '@shared/navHidden'
import { RailTip, navRowLabel, type NavRow } from './NavRows'
import type { NavHidden } from './useNavHidden'

export function NavHiddenFoot({ rows, hide, rail }: { rows: readonly NavRow[]; hide: NavHidden; rail: boolean }): JSX.Element | null {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const list = hiddenRows(rows, hide.hidden)
  if (list.length === 0) return null
  const words = `Show hidden (${String(list.length)})`
  const close = (): void => setAnchor(null)
  return (
    <>
      <RailTip rail={rail} title={words}>
        <Box
          component="button"
          type="button"
          data-testid="nav-hidden-open"
          aria-haspopup="true"
          aria-expanded={anchor !== null}
          aria-label={words}
          onClick={(e: React.MouseEvent<HTMLElement>) => setAnchor(e.currentTarget)}
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: rail ? 'center' : 'flex-start',
            gap: 0.75,
            width: '100%',
            minHeight: 24,
            px: rail ? 0 : 2,
            border: 0,
            bgcolor: 'transparent',
            color: 'text.disabled',
            font: 'inherit',
            fontSize: 12,
            cursor: 'pointer',
            '&:hover': { color: 'text.secondary' },
            '& svg': { fontSize: rail ? 'var(--nav-icon)' : 14 }
          }}
        >
          <VisibilityOffOutlinedIcon />
          {!rail && words}
        </Box>
      </RailTip>
      <Menu
        anchorEl={anchor}
        open={anchor !== null}
        onClose={close}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        {list.map((row) => (
          <MenuItem
            key={row.view}
            dense
            data-testid={`nav-hidden-show-${row.view}`}
            onClick={() => {
              if (list.length === 1) close()
              hide.setHidden(row.view, false)
            }}
          >
            <ListItemIcon>{row.icon}</ListItemIcon>
            <ListItemText primary={navRowLabel(row)} secondary="Show in the menu" />
          </MenuItem>
        ))}
        <Divider />
        <MenuItem
          dense
          data-testid="nav-hidden-show-all"
          onClick={() => {
            close()
            hide.showAll()
          }}
        >
          <ListItemIcon>
            <VisibilityOutlinedIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary="Show all" />
        </MenuItem>
      </Menu>
    </>
  )
}
