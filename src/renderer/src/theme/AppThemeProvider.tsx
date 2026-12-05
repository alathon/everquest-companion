// AppThemeProvider - the main window's MUI theme, in the look the player picked (Preferences >
// Appearance > Colorblind-friendly colours; shared/goodBad.ts). The pick is a localStorage bit read
// through the same live subscription the other view prefs use, so flipping the switch re-themes the
// whole window at once, and the overlay windows follow it through the storage event
// (overlay/goodBadColors.ts).

import type { JSX, ReactNode } from 'react'
import { ThemeProvider } from '@mui/material/styles'
import CssBaseline from '@mui/material/CssBaseline'
import { themeFor } from './theme'
import { useColorblind } from '../lib/useColorblind'

export function AppThemeProvider({ children }: { children: ReactNode }): JSX.Element {
  const colorblind = useColorblind()
  return (
    <ThemeProvider theme={themeFor(colorblind)}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  )
}
