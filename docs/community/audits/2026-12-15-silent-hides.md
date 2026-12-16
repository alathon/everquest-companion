# Silent hides: every list that drops rows by a rule, and its way back (2026-12-15)

Owner, 2026-12-15, after the Gear tab hid Blessed Guardian and Champion Arrows for his Cazic Thule character with no
filter on screen: "we need to make sure nothing is ever hidden if we don't have a filter to bring it back". The law is
in AGENTS.md "UI conventions" ("NOTHING IS HIDDEN WITHOUT A WAY BACK"); requirements/ui-consistency.md has the row.

Built on branch `no-silent-hides-1215`. Shared pieces: `components/HiddenByFiltersNote.tsx` (`reason` + `onShow` give
"N hidden: <reason> · Show"), `planner/bisHidden.ts`, `planner/planDeityHidden.ts`, `pets/usePetEra.ts`.

Verdicts: VIOLATION = no control and no count; PARTIAL = a control but no count (or the reverse); OK = both;
DATA-REMOVAL = out of the game by an owner ruling, allowed to stay out.

## Fixed on this branch

| Screen | Rule | Control | Count |
| --- | --- | --- | --- |
| Gear | deity (`gearFilter.matchesIdentity`, `GearFilters.deityOn`) | "Deity: X" chip (`gear-deity-toggle`), stored in the form, reset by Clear filters | `gear-deity-hidden`, empty-list line |
| Best in slot | deity (`bisAdmits` -> `usableBy`) | "Deity: X" switch (`bis-deity`, prefs `deityOn`) | `bis-deity-hidden` |
| Plan | deity (`wearable`, route and equip advisory) | "Deity: X" chip (`plan-deity-toggle`, `eq.plan.deityOn`) | `plan-deity-hidden` |
| Pets > Pet wishlist | not out yet (chip read "Era: all") | the chip's "Also show what is not out yet" row (`eq.pets.bisEra`, shared with Pets BiS) | `pets-wish-not-out-hidden` |
| Pets > Proc Exaltations to go get | not out yet | same | `pets-exalt-wish-not-out-hidden` |

Taken back out the same night: the "Hide replaced items" switches and counts on Best in slot and the Pet Den's sheet
(owner, 2026-12-15: "we don't need a filter and we never want to see replaced items"). Replaced items are DATA-REMOVAL: never offered, no
switch, no count; one the player holds still shows where worn or held, tagged "replaced by X" (branch `bis-speed-1215`).

Checked and left: BiS "Lore placed once" is a rule of the set, not a hide; BiS era and Excluded already had chips
("Excluded (N)"); the Gear Era menu and Owned toggle already had chips and empty-list counts.

## Still open (owner rule binds; fix each the same way)

| Screen | List | Rule (where) | Control | Count | Verdict |
| --- | --- | --- | --- | --- | --- |
| Mobs | zone roster (no search) | not out yet (`mobZone.rosterInZone`, `useEraView('mobs', false)`) | chip is `later laterByDefault`, no switch, reads "Era: all" | no | VIOLATION |
| Maps | mob pane "Named mobs" | "a"/"an" commons (`mobPins.ts` `isCommonMob`) | heading says "Named mobs"; "Named only" chip is a different rule | no | VIOLATION (labelled scope; owner to rule) |
| Tradeskills | Route steps | Recipes tab's Hide trivial (`RoutePanel.tsx`, `tradeskillRouteExplore.ts`) | only on the Recipes tab | basis line states the trivial floor | VIOLATION (leaning PARTIAL) |
| Gaps | Mobs, own names | "Mark as player" (`gapPlayers.ts`, `useGapsList.ts`) | none, no unmark | no | VIOLATION (player's own mark) |
| Buffs | message-overlay diagnostics | 'unknown' verdict, cap 200 (`BuffsView.tsx`) | none | no | VIOLATION (diagnostics panel) |
| Quests | browse | out of era, unticked releases (`questBrowse.ts`, `QuestBrowse.tsx`) | chip `later={false}`, no switch | only while searching | PARTIAL |
| Bazaar | items | Hide No Drop, on by default (`bazaarFacts.ts`) | switch | no | PARTIAL |
| Bosses | board | mini bosses, off by default (`rosterFilter.ts`) | switch | only on a search | PARTIAL |
| Bosses | era panels | unticked release | Era chip | no | PARTIAL |
| Plan | route | unticked releases, unknown era, hidden-zone witnesses (`progressionPlan.ts`) | Era chip | no | PARTIAL |
| Pets > Best in slot | sheet | Current era (`eraUnconfirmed`, unknown era too) | Era chip | no | PARTIAL |
| Pets > Storage | table | items the pets cannot wear (`petPlan.ts`) | title, Pick pets | no | PARTIAL (low) |
| Maps | mob pane, Voidlings table, zone picker | Era chip (`mobPins.ts`, `MapVoidlings.tsx`, `useMapData.ts`) | Era chip | no | PARTIAL |
| Mobs | search | unticked releases | Era chip | only at zero hits | PARTIAL |
| Exaltations (planner) | donor list | era, non-equippable, Usable by me (`plannerData.ts`) | chips, Clear filters | only when empty (class has its line) | PARTIAL |
| Leveling | Guide | era, wishlist-only, exclude raids, floors (`levelingGuideZones.ts`) | switches, chips, fields | no | PARTIAL |
| Collections | chapter rail | completed chapters (`collections/view.ts`) | Show completed (pages pane) | pages only | PARTIAL |
| AA | sub-tabs | "Usable by these classes" (`aaBoard.ts`) | toggle | no | PARTIAL |
| Achievements | Slayer plan | era, level, no faction hits (`slayerPlan.ts`) | chip, box, switch | no | PARTIAL |
| Combat | meters | You / Group scope (`meterScope.ts`) | toggle | no | PARTIAL |
| Gaps | all domains | Days back 60 (`gapsAllCharacters.ts`) | field | no | PARTIAL (low) |
| Gaps | Spell vendor updates | done (`SpellVendorUpdates.tsx`) | Show done chip | no | PARTIAL (low) |
| Leveling | Best spells catalogue | other classes | text toggle | no | PARTIAL (low) |

## Data removals (allowed to stay out; said where made)

- Spells taken out of play (`ownersKeep`, `applySpellRemovals`): shown only if your book has them.
- Voidlings the game removed (`shared/voidlings.ts VOIDLINGS_REMOVED`).
- BiS and Plan: unobtainable, Temporary/Summoned and `Class: NONE` rows (`bisSheet.neverPlaced`, `gear.isRecommendable`); a held copy still counts.

## Already OK (patterns to copy)

Loot ledger (Era chip + `HiddenByFiltersNote`), Wish list, Tradeskills recipes, Maps Loot here, Gaps ShownLine (done,
uncertain), Bosses "Hidden (n)", Factions "Hide maxed (n)", Chat "Noise filter (N hidden)", Quests "Show not in game (N)",
Unlocks "Hide what is open", Spells suggested set "Show left out, and why (N)", Pets BiS "Excluded (N)".
