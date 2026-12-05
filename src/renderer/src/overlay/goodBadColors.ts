// goodBadColors.ts - Colorblind-friendly colours (Preferences > Appearance) in this overlay window
// (shared/goodBad.ts). The overlay bundle is MUI-free, so there is no theme to swap: the window's
// root carries the colorblind set's custom properties while the look is on and none while it is
// off, and every `goodBadVar` colour on an overlay falls back to its own shade. The main window
// writes the switch to the storage both windows share, so an open overlay changes on the storage
// event, the way the overlay font does (fontPick.ts).

import { COLORBLIND_KEY, GOOD_BAD_VAR, goodBadVars, readColorblind } from '../../../shared/goodBad'

function apply(): void {
  let on = false
  try {
    on = readColorblind(localStorage.getItem(COLORBLIND_KEY))
  } catch {
    // A blocked store is the standard look.
  }
  const root = document.documentElement.style
  const vars = goodBadVars(on)
  for (const name of Object.values(GOOD_BAD_VAR)) {
    const value = vars[name]
    if (value === undefined) root.removeProperty(name)
    else root.setProperty(name, value)
  }
}

/** Apply the look now and on every change Preferences makes. */
export function installGoodBadColors(): void {
  apply()
  window.addEventListener('storage', (e) => {
    if (e.key === COLORBLIND_KEY || e.key === null) apply()
  })
}
