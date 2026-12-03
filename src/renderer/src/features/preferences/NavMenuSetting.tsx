// NavMenuSetting - Preferences > Appearance > Left menu (fork #10): the menu's own text size and
// row height. Both are localStorage values (components/useNavMenu.ts), so the drawer beside this
// card moves on the press. ONE BORDER: PreferencesView wraps each item, so this is a bare Stack.
//
// AND WHICH TABS THE MENU SHOWS (owner, relayed 2026-12-02: "to get it back maybe a button or
// preference somewhere that lets them show them"): one box per tab, ticked while it shows. The same
// stored list as the menu's eye and its "Show hidden (N)" (components/useNavHidden.ts).

import { type JSX } from 'react'
import { Box, Checkbox, FormControlLabel, Stack, Typography } from '@mui/material'
import {
  NAV_ROW_DEFAULT,
  NAV_ROW_KEY,
  NAV_ROW_STEPS,
  NAV_TEXT_DEFAULT,
  NAV_TEXT_KEY,
  NAV_TEXT_STEPS,
  navPx,
  navStepEnds
} from '@shared/navMenu'
import { useNavStep } from '../../components/useNavMenu'
import { NAV_TABS } from '../../components/NavDrawer'
import { navRowLabel } from '../../components/NavRows'
import { useNavHidden } from '../../components/useNavHidden'
import { PrefStepper } from './PrefStepper'
import type { PrefItem } from './PreferencesView'

/** A labelled row with one stepper on the right, the shape the Overlays card's rows have. */
function Row({ label, children }: { label: string; children: JSX.Element }): JSX.Element {
  return (
    <Stack direction="row" sx={{ alignItems: 'center' }} spacing={1}>
      <Typography variant="body2" sx={{ flexGrow: 1, minWidth: 0 }} noWrap>
        {label}
      </Typography>
      {children}
    </Stack>
  )
}

/** One box per tab, under the menu's own headings; unticking hides the tab from the menu. */
function TabsShown(): JSX.Element {
  const { hidden, setHidden } = useNavHidden()
  return (
    <Stack spacing={0.5} data-testid="pref-nav-tabs">
      <Typography variant="body2">Tabs in the menu</Typography>
      {NAV_TABS.map((group) => (
        <Box key={group.heading ?? 'top'}>
          {group.heading !== null && (
            <Typography variant="caption" sx={{ color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 1 }}>
              {group.heading}
            </Typography>
          )}
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
            {group.rows.map((row) => (
              <FormControlLabel
                key={row.view}
                data-testid={`pref-nav-show-${row.view}`}
                sx={{ m: 0, '& .MuiFormControlLabel-label': { fontSize: 13 } }}
                control={
                  <Checkbox
                    size="small"
                    sx={{ p: 0.5 }}
                    checked={!hidden.includes(row.view)}
                    onChange={(e) => setHidden(row.view, !e.target.checked)}
                  />
                }
                label={navRowLabel(row)}
              />
            ))}
          </Box>
        </Box>
      ))}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        A hidden tab still opens from links and Back. Preferences is always in the menu.
      </Typography>
    </Stack>
  )
}

function NavMenuSetting(): JSX.Element {
  const [text, stepText] = useNavStep(NAV_TEXT_KEY, NAV_TEXT_STEPS, NAV_TEXT_DEFAULT)
  const [row, stepRow] = useNavStep(NAV_ROW_KEY, NAV_ROW_STEPS, NAV_ROW_DEFAULT)
  return (
    <Stack spacing={0.5}>
      <Row label="Text size">
        <PrefStepper
          kind="size"
          value={navPx(text)}
          name="the left menu"
          {...navStepEnds(NAV_TEXT_STEPS, text)}
          onStep={stepText}
          testid="pref-nav-text"
        />
      </Row>
      <Row label="Row height">
        <PrefStepper
          kind="spacing"
          value={navPx(row)}
          name="the left menu"
          {...navStepEnds(NAV_ROW_STEPS, row)}
          onStep={stepRow}
          testid="pref-nav-row"
        />
      </Row>
      <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="pref-nav-note">
        This sizes the left menu only; In-app text size scales it too.
      </Typography>
      <TabsShown />
    </Stack>
  )
}

/** The Appearance section's item. The section passes its own size words in for the search. */
export function navMenuItem(sizeWords: string): PrefItem {
  return {
    id: 'nav-menu',
    label: 'Left menu',
    keywords: `${sizeWords} menu sidebar side bar left nav navigation drawer tabs rows row height taller shorter menu size row spacing spacious gap gaps compact dense density tight height padding hide hidden show tabs ignore eye`,
    content: <NavMenuSetting />
  }
}
