# The 2026-12-01 game patch: what to check in the app

Opened 2026-11-30, from the patch notes the owner pasted the night before ("Patch Notes 12/1/2026").
The wiki edits the patch calls for are a separate list for the owner:
[2026-12-01-patch-wiki.md](2026-12-01-patch-wiki.md). Status at the bottom.

Prose from the patch notes is quoted as data. Nothing here is a ruling until the owner says so.

## Phase 1: right after the patch, before any release

### 1. The client spell file (`spells_us.txt`)

The patch touches endurance costs ("Endurance cost modifiers now apply everywhere you spend
endurance"), a target type ("Fixed the target type for the spell Healing Touch") and the spell
details window, so the file is likely regenerated. The last two patches (2026-10-13, 2026-11-16)
each added a column.

- The layout is read from the file in two copies of one rule: `src/main/resist/spellsUsLayout.ts`
  (TypeScript) and `engine/crates/fold/src/spells_us/layout.rs` (Rust). Check that both still find
  the effect slots, icon and resist adjustment on the patched file: parse it and spot-check rows the
  app leans on (Plague id 32, Scourge id 31, Strength, Harnessing of Spirit, Infusion of Spirit,
  Talisman of Altuna).
- What depends on it: the buff solver's exact stacking tier, spell icons, resist types, the Combat
  set's DoT kinds (`UnlockSpell.resist`), and spell figures (game file figures win over the wiki's;
  branch `spell-figures-client`, merged, shipped in 0.1.61).
- Known bug to fix at the same time: `src/main/gapSpellFacts.ts` reads raw columns without the
  layout shift (resist adjust from the wrong column since 11-16; Ice Comet reads "Cold (0)"). It
  feeds the Gaps tab's Copy wiki page. Route it through `unshiftRow` and the named field constants.
  Fixed 2026-11-30 (Status).
- Re-run the Scourge vs Plague check on the new file if the file changed (`spell-figures-client`
  is on the trunk and in 0.1.61, so the check runs against the trunk).

### 2. Death messages with spell suffixes

"Death messages for deaths caused by spells now include the spell's upgrade suffix." The engine
matches `^(.+?) has been slain by (.+?)!$` and `^You have been slain by (.+?)!$`
(`engine/crates/eqlog/src/parse/world.rs` ~line 104), and `" died."` (~line 249). The new lines'
shape is unknown. After the first log with a spell death:

- grep the log for the new death lines and compare them with the regexes;
- check what the kill and death counters, the meter's killer names and the timers make of them
  (a killer name with "'s Plague VII" on the end would split one killer into many).

### 3. Pet messages

"Pet limit messages now show how many pets you have and where your pet allowance comes from."
Check whether any parser reads the old pet limit text (grep the engine and `src/main` for the old
wording once the new line is seen). None was found on 2026-11-30, so this is a check, not a known
break.

### 4. Nothing to do (read and ruled out, 2026-11-30)

- Dungeon Crawl: the Plane of Hate change is which NPCs count, not the reward lines the Leveling
  guide reads ("You have completed the Dungeon Crawl and earned reward loot!").
- Consider colors, the pet window, rain, the combat stance, right-click to open, buff-window click
  through, experience percent rounding: none of these reach the log the app reads.
- Loadout swaps: chat goes back into its windows; the log is unchanged. The saved-set labels
  (class combo from the character's own /who row, `src/shared/spellSetLoadoutClasses.ts`) do not
  depend on it.

## Phase 2: wiki data into the app

After the owner (or anyone) has made the wiki edits in the wiki list, run the delta scrape (the
`wiki-delta` skill) so the app's committed data picks them up. The one the app shows directly:
Keeper of Souls' new drop on the Plane of Sky tab and in loot lookups. The release skill already
requires a delta scrape first.

## Phase 3: release

The usual release checks (`community-release` skill), after Phases 1 and 2.

## Status

- 2026-11-30: opened. Nothing checked yet; the patch is not out.
- 2026-11-30: the `gapSpellFacts.ts` bug (section 1) is fixed on branch `gaps-spell-figures`: rows go
  through `spellsUsShift` + `unshiftRow`, then named fields (icon 75, resist adjust 78, description id
  85, unshifted). Ice Comet reads `Cold (-10)` on the owner's 2026-11-16 file; test
  `tests/gapSpellFactsLayout.test.mts` covers unpatched, 10-13 and 11-16 rows. Re-check Ice Comet's
  icon, resist and description after the patch.
- 2026-12-01: Phase 1, section 1 checked on the patched `spells_us.txt` (owner's install, read
  only):
  - Layout: 191-field rows, effect slots at raw 190 (were 190 fields, slots 189, on 2026-11-16);
    both readers detect shift 18 (was 17). The new column is inside raw 145..189, the block
    `unshiftRow` / `layout::unshift` already drops. Every column the readers take is unmoved: id
    join against the 2026-11-16 parse, 48,297 rows. No code change.
  - No cache version bump: the cache is keyed on the file's size and mtime, and the readers were
    already right for the new layout.
  - Scoped tests on the new file: 156 TS tests in 17 files, `cargo test -p fold spells_us` 36, all
    green. Synthetic 191-field rows added to `tests/spellsUsLayout.test.mts`,
    `tests/gapSpellFactsLayout.test.mts` and `layout.rs`'s tests.
  - Data changes in the columns the app reads: Drain Touch (74132) target type 5 -> 13; Manifest
    Elements (1936) cast 0 -> 8000 ms; the Firiona Vie ports (2287, 46843, 58472) renamed
    "Tomar's Terrorfields"; new rows Bloodbound (74150) and Vigor Convert (74153), learnable by
    no class; Rage of Keras (4725) slot 2 AC -> haste. Healing Touch (74130, 842): no change in the
    columns read (the fix is likely server side, or in a column no reader takes). Nothing changed
    for WAR, MNK or SHM in the columns read. Plague (32) and Scourge (31) are not
    among these changes.
  - Not diffed: the endurance cost column (no reader takes it).
- 2026-12-01: sections 2 (death messages with spell suffixes) and 3 (pet limit text) still wait on
  a log written after the patch. Phase 2 (the delta scrape after the owner's wiki edits) not done.
