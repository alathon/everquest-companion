# colorblind-mode: what was asked for

Colorblind-friendly colours: a Preferences switch that redraws the app's good / bad colours for
red-green colour blindness, in the main window and the overlays. Newest at the bottom. Nothing
listed here is removed or narrowed without the owner's word (RULES.md, rule 19). Code:
`shared/goodBad.ts`, `theme/theme.ts`, `preferences/ColorblindSetting.tsx`; laws in BRANCH_NOTES.md
"Colorblind-friendly colours".

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-04 | owner (via the coordinator chat, on the Factions red/green ruling) | "lets stick to red/green and they can click colorblind mode instead": the standard look keeps red for losses and green for gains; colour-blind players get a mode of their own. | built (branch `colorblind-1204`), not yet seen on screen: Preferences > Appearance > Colorblind-friendly colours. |
| 2026-12-04 | owner | "yes sure might as well, i like your orange for red instead for colorblind mode but no idea what the standards are, i sort of like it all the time actually": a colorblind mode where losses are orange, on the common standard. | built (same branch): the Okabe-Ito set for deuteranopia / protanopia: good blue `#56b4e9`, bad orange `#e69f00`, caution yellow `#f0e442` (caution moves because the standard amber sits on the new orange; good is never green, since green beside orange is not safe for deuteranopia). The switch is OFF by default, so the standard look is unchanged for everyone else; "all the time" is the owner's to turn on. |
| 2026-12-04 | owner (via the coordinator) | The setting lives with the display settings, is persisted like them, applies live, and reaches the overlay windows; its helper text names the standard ("Blue and orange instead of green and red"). | built (same branch): second item of Preferences > Appearance, a localStorage bit (`eq.colorblind`) like the left menu's sizes; the main window re-themes on the click, open overlays follow through the storage event; a sample line (Gain / Loss / Caution) draws in the live colours. |
| 2026-12-04 | owner (via the coordinator) | Theme-driven: every place that uses the success / error / warning tokens follows the switch with no edit of its own; hard-coded reds and greens that mean good / bad are routed through the tokens; class, damage-type and other identity colours stay. | built (same branch): palette swap in `theme.ts`; the sweep's converted and left lists are in BRANCH_NOTES.md "Colorblind-friendly colours". |
