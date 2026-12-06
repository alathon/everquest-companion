# branding: what was asked for

The Community Edition's logo and how the app credits the original author. Every request this area
has taken, newest at the bottom. Read it before changing the logo, the icon files or the credit
wording; nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

Files: the drawings are `build/logo/*.svg`; `npm run gen:icon` (`scripts/gen-icon.mts`) writes
every icon file from them; the credit wording is in the app's Preferences > Thanks
(`src/renderer/src/features/preferences/ThanksSetting.tsx`), the README (intro, License, Thanks)
and the landing page (`site/`, author section and footers).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-05 | owner | Replace the original author's "EQC" tile with the Community Edition's own logo, everywhere. L1: the Waypoint Compass (option B of three drawn); keep the Wayfinder Lantern (option A) files beside it so a swap later is a one-file change. | built (branch `logo-compass-1205`): `build/logo/compass*.svg` and `lantern*.svg`; the swap is the `MARK` line in `scripts/gen-icon.mts` plus `npm run gen:icon` |
| 2026-12-05 | owner | L2: no colour change; the app's own palette as the drawings already use (gold #d9b25f, blue #6fb3d2, near-black #0f1115). | standing |
| 2026-12-05 | owner | L3: the logo in every place: app window, taskbar, tray (its own multi-size .ico, so 125% and 150% displays get 20 and 24 px drawings instead of a blurred 16), the build icon electron-builder uses (also the installer's), README, docs, and the website (favicon and top bar). The hand-drawn 16 px drawing for 16 px slots. | built (branch `logo-compass-1205`): `build/icon.ico` (16 to 256), `build/tray.ico` (16/20/24/32/40/48), main window `icon`, README header, the installer screenshot in docs/INSTALL.md, `site/assets/icon.png` and `favicon.ico`. Needs the real `npm run dist` (RULES.md rule 11) before the exe and installer are seen |
| 2026-12-05 | owner | No installer behaviour change: only the icon file swaps; electron-builder.yml nsis settings stay (no sidebar or header bitmaps, oneClick unchanged). | standing |
| 2026-12-05 | owner | L4: keep "Copyright © 2026 Josh Moyers" (FSL-1.1-MIT requires it; LICENSE text not edited) and make it obvious, kindly worded, which parts are his: the original app and code are his work and his copyright; the Community Edition builds on it, maintained by Kaltinril and contributors; the new logo is the Community Edition's own. In the app's About/credits place, the README, and the website footer. Short, warm, plain. | built (branch `logo-compass-1205`): Preferences > Thanks, README intro, License and Thanks, site author section and both footers |
