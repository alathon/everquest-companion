# Spell sets and the newest spell of each line (fork #13)

Opened 2026-11-29. Requirements: `../../requirements/spell-sets.md`. Status at the bottom.

## What the game stores (measured on the owner's install, 2026-11-29, files read only)

- Spell sets live in the same per-loadout character file as macros:
  `<Character>_<server>_LO<n>.ini` in the game folder, section `[SpellLoadouts]`. Not the `UI_`
  file. Files were copied to a scratch folder and read there; nothing in the game folder was
  written, moved or held open.
- Keys, measured on four files that hold the section (20 and 27 sets):
  - `SpellLoadout<N>.inuse=1|0` for N = 1 to 60, all written first, in N order. 60 slots, so the
    game's limit is taken to be 60 sets (inferred: the message table says "You have reached the
    limit of %1 spell sets" with no number; no file was seen at the limit).
  - Then, for each slot with `inuse=1`: `SpellLoadout<N>.name=<text>` and
    `SpellLoadout<N>.slot1=` to `slot14=`. Fourteen gems always written; an empty gem is `-1`.
  - A slot with `inuse=0` writes no name and no gems.
- A gem holds the spell's ID from the player's `spells_us.txt` (field 0), not a name: `158` is
  Stamina, `170` Alacrity, `74067` Slugs Healing (EQL's own ids run from about 74000). The app
  already reads that file (`src/main/spellIds.ts`, the macro editor's lookup).
- The used slots are in name order, case folded (`BuffSet`, `Damage`, `EnchBuffs`, `LORD`,
  `Ranger`, `RESET: Damage`, `RESET:buffs`, `ResistBuffs`, `WBM: All`, ...). So the game re-sorts
  on save, and a set's number is not stable: saving a new set moves every set after it down one.
  This matters for `/memspellset <index>` and for any write-back.
- Names keep spaces, colons and case (`WCM: BUFF`, `RESET:buffs`). No length limit found in the
  UI files or the message table.
- Lines end CRLF; the file reads as Latin-1 like `[Socials]` (`src/main/ipc/macros.ts`).
- Two characters' files (Kaltinril, Prettyboygeorge) hold the same 20 sets: the game's Copy UI
  Settings window has a "Loadouts" box (`EQUI_LayoutCopyWindow.xml`), probably these sets (not
  proven: it could mean class loadouts).
- Game text (`eqstr_us.txt`): "Load spell set", "Save spell set", "Delete spell set", "Enter
  spell set name:", "Spell set %1 saved.", "Spell set %1 loaded.", "Spell set %1 deleted.",
  "No such spell set exists. Usage: /memspellset < index | partial name >".
- **The game already has a guard against saving over a set:** Options, Automations tab, "Save
  Set": "Toggle whether you want to receive a confirmation window when saving over an existing
  spell set, hot button set, or extended target set" (`EQUI_OptionsWindow.xml`,
  `OGP_SaveSetConfirmCheckbox`; `SaveSetConfirm=1` in the owner's `eqclient.ini`). Worth telling
  the reporter; not tried in game by us.
- The log already names sets: "Spell set X saved / loaded / deleted." The app folds these into
  `SpellSetsSnap` (`src/shared/spellSets.ts`, JOS-391), names and observed spells only.
- When the game writes the file: on 2026-11-28 the owner's last "saved" line was 22:35:22 and the
  file was written at 22:40:31, mid-fight, with no camp or zone near it. So the write is not at the
  save line itself; when it is, is unknown. The 2026-11-20 macro test found the file rewritten
  within seconds of a macro save.

## What already exists in the app

- Spellbook tab, "Newest rank only" chip: hides rungs a later on-screen rung replaces
  (`spellbook.ts`, `newestOnly`).
- Loadout tab: buff set, combat set, heal set, and the Utility pane (`spellUtilitySet.ts`): the top
  castable rung of every line, for the categories the other panes do not cover.
- The shipped ladders: `src/main/data/spellLines.json` (per class, ordered members), carried onto
  every `UnlockSpell` as `line` and `replaces`.
- Spell drill page: one spell's whole ladder and when the combo gets each rung.

## Phases

- **P0, read only (no game write):**
  - Built 2026-11-29: the Spells area's **Lines** tab. For the classes picked (the Loadout tab's
    picker and pin) and a level (the log's, or typed; capped at `levelCapNow()`, 55 from Kunark),
    the newest castable rung of every line, by job (Buffs, Heals, Damage, Debuffs, Crowd control,
    Pets, Other), each with the next rung and its level. Classes merge: a rung one class has
    outgrown is hidden for all (a reincarnated character is one bar). Out-of-era successors hide
    nothing. A chip hides one-off spells. `src/shared/spellLineRef.ts`, tests in
    `tests/spellLineRef.test.mts`.
  - Built 2026-11-29: the Lines tab's second pane, **Saved spell sets**. Every character file's
    `[SpellLoadouts]` read fresh (`src/main/ipc/spellSetFiles.ts`, channel `spells:setFiles`,
    the macro editor's file picker), ids named from the player's `spells_us.txt`, the player's own
    character first, a file picker, "Copy as text", and the pairs of sets that hold the same
    spells (gem order ignored) or are one or two spells apart (`similarSets`; sets under three
    spells skipped). Parser and rules: `src/shared/spellSetsFile.ts`, tests
    `tests/spellSetsFile.test.mts` on a fixture written from the format above. On the owner's
    Drywrought file it finds "WSHDSHM: buff" and "WSHDSHM: Combat" identical.
  - Built 2026-11-30 (branch `spell-set-backup`; merged, shipped in 0.1.61), not yet seen on
    screen: the app's own **copies** of a character file, for "often I save over important spell sets by accident". The game folder
    stays read only: nothing there is written, moved, renamed or held open.
    - Where: `<userData>/spell-set-backups/`. Names are the macro editor's
      (`shared/macros/backups.ts`): `<file>.companion-original-<date>.bak` (the first copy, kept
      forever) and `<file>.companion-last-<date_time>.bak` (later copies, the newest 20 kept,
      `SPELL_SET_BACKUPS_KEPT`; the oldest go only after the new copy is written and read back).
    - What: the WHOLE file byte for byte (owner's coordinator, 2026-11-30, for P2: a restore or a
      "back up before write" needs the whole file); the change test looks at the sets alone
      (`setsChanged`: names and gems in file order; other sections, line endings and slot numbers
      do not count).
    - When: each read of the pane's channel (`spells:setFiles`) queues a copy of every file whose
      sets differ from its newest copy, from the bytes already read (no second read of the game
      file); "Back up sets" reads the picked file fresh and does the same. Unchanged sets make no
      copy (the button says so). Copies, lists and reads run one at a time in main.
    - Pane: "Back up sets", "Copies (N)" with each copy's date and set count, "View" draws the
      copy's sets in the pane's own list (Copy as text copies them), with a banner naming the
      sets changed since, only in the copy, and not in the copy (`diffSets`, names case folded).
    - For P2: `backUpSpellSets({ force: true })` is the "back up before write";
      `readSpellSetBackup` returns a copy's exact bytes for a restore; `listSpellSetBackups` lists.
    - Code: `src/shared/spellSetBackups.ts` (pure), `src/main/spellSetBackups.ts` (disk, the macro
      editor's `nodeGameFileIo`: new file, flushed, read back), `main/ipc/spellSetFiles.ts`,
      `features/spells/SpellSetBackups.tsx`. Tests `tests/spellSetBackups.test.mts`.
    - Defaults taken: whole file, not the section (above); auto copy on every read of every file
      with sets, not only the picked one (the accident may be on another character); 20 dated
      copies plus the first; the first copy's name carries the day only (the macro editor's
      name); no restore into the game file (P2); no "open the copies folder" button.
- **P1, suggestions:** a suggested set for the level from the Lines tab and the Loadout tab's
  buff, combat and heal sets, trimmed to the gem count; compare a saved set against it ("3 gems
  are older rungs: Healing -> Greater Healing").
  - Built 2026-11-29 (branch `spell-set-suggest`; merged, shipped in 0.1.60), not yet seen on
    screen. Owner's reading of the ask: "he wants to be able to say 'givve me the best Reincarnate buff set' or something and it
    give me the best for his level", "and also he wants it to recommend so he can manually pick
    it". Read only: nothing is written to the game.
  - Spells > Lines, above the list: "Suggested set" chips Buffs, Heals, Damage, for the tab's
    classes and level. Up to 14 gems (`SPELL_SET_GEMS`; the owner's level-50 character has 14),
    best first, each with its level, line and why ("STR +67", "DD #1"); "N more did not fit";
    Copy as text. `src/shared/spellSetSuggest.ts`, tests `tests/spellSetSuggest.test.mts`.
  - Ranking reused, not new: Buffs = the Loadout tab's stacking solver (`loadoutCandidates` +
    `buildLoadout`, the player's spell file for exact verdicts, pet buffs left out); Heals and
    Damage = the Leveling tab's `bestSpellsAt` spent by `combatSet` breadth first (best of each
    table before any second pick). Only spells the Lines tab lists are offered, so an outgrown rung
    is never suggested (classes merge), except an upgraded older rung that wins on rank (below).
  - Ranks the log has seen (built 2026-11-30, branch `spell-set-ranks`; merged, shipped in 0.1.61;
    not yet seen on screen):
    each spell is valued at the rank the log saw (`ObservedSpellRanksSnap`; an observed I is base):
    heals and damage through `bestSpellsAt`'s `observed`, buffs through `loadoutCandidates`'
    `tierOf` (`spellScale.ts`, no second scaler). Rule (2026-11-30, owner: "newer spell should
    always win, they need to upgrade their spells, perhaps indicate ..."): the newest rung always
    takes its line's gem. An older rung the Lines tab hides whose ranked value is STRICTLY higher
    than the newer rung's (the newer read at its own seen rank, else base; first table both are in,
    that table's rank column; buffs: the solver's score) becomes an upgrade hint on that gem:
    "Older Frost Shock at rank IV hits harder: upgrade Ice Shock" (`shared/spellSetRankHints.ts`).
    Until 2026-11-30 the older rung took the gem. Why text: "DD #1, rank IV seen"; a buff names its rank
    only where the rank moved its score (a percent stat has no rate). No figure: base, nothing said.
    The compare lists such a saved rung as older, with the same hint after it. The overlay follows
    (same `suggestSpellSet`, ranks passed). Show ranks (owner: "Yes but give them a setting or
    toggle to hide it"): "Ice Shock (rank IV)" on the overlay and in Copy as text, shown by default;
    one localStorage key `eq.spellSetOverlay.ranks`, toggled by the overlay footer's Rank button and
    the tab's Show ranks box.
  - Combat set (2026-11-30, branch `spell-sets-combat`; owner: "Damage is really combat mode where I
    put direct damage, dots, aoe, debuff, dispell, cures, haste, regen, heals", "You can't switch
    spell sets in combat"): the suggested Damage set is Combat. Gem order: damage round 1, then slow,
    malo, cripple, dispel, one cure (poison first), haste, regen, heal, pet
    (`shared/spellCombatRoles.ts`, Lines-listed spells only), then more damage, then other cures. The
    internal kind id stays `damage`. Against the owner's WAR/SHM/MNK sets: 12 of 14 at 50, 10 of 12
    at 33. Still missed: Odium (filed as a Curse-line debuff, not a DoT), Spirit of the Puma (proc
    buff), Form of the Bear (self illusion), Tortoises Healing (24 s snare HoT; regen takes a minute
    or more). The Loadout tab's combat set (`spellCombatSet.ts`) is unchanged.
  - Damage shield (2026-12-01, branch `spell-sets-combat-ds`; owner: "damage sheilds can be combat
    but lower priority"): Combat's last role, after pet, outside the room round 1 leaves for the
    roles; the shields the Buff set leaves out as short (1 to 20 minutes at the level), most per hit
    at the level, then newest. DRU 50 Legacy of Spike, MAG 50 Shield of Lava.
  - DoT kinds (2026-11-30, branch `spell-sets-dots`; owner: "for DOT's you want to put all the
    highest ones you have from different lines, like i do (disease, poison, curse)", "yes odium is
    a DOT"): Combat's round 1 holds the best DoT of each kind (counter laid on, else the client's
    resist axis `UnlockSpell.resist`, else a word in the line name), as many as the roles leave
    room for; the gem says "DoT #2, curse". Odium was a debuff only in the catalog without the game
    folder (its wiki page has no damage line; the client row gives it 217+2L to 325 a tick, so
    with the folder it was already a DoT). His sets with the folder: 13 of 14 at 50 (not Spirit of
    the Puma), 10 of 12 at 33.
  - Spellbook marks (owner's review, 2026-11-29): the app reads no spellbook
    (`/outputfile spellbook` has no sample yet), so a gem is marked "not seen in your spellbook"
    when the log never saw it memorized, in a set or cast, and the character's own saved sets do
    not hold it. Marked only, never dropped or reordered. Nothing known: nothing flagged.
  - Compare: pick a saved set (every character file, yours first); its gems that a newer listed
    rung of their ladder replaces at the level are named ("Healing -> Greater Healing (L20)"),
    walking `replaces` forward, names case folded.
- **P2, write sets back:** the macro editor's rules carry over as written: refuse while the game
  runs, back up before the write, show the diff, one-click restore. A write must keep slots 1 to
  60, the `inuse` lines first, and the name order the game uses.
  - Owner's go, 2026-11-30: "get issue 13 done" (fork #13's first ask is the editor), taken as the
    word to build P2. In-game test 1 (2026-11-29) had already shown the game reads the file at a
    full start.
  - Built 2026-11-30 (branch `spell-set-editor`), beta; merged, shipped in 0.1.61. Not yet seen on
    screen, never run against a real game folder; in-game tests (a) to (d) owed.
  - Spells > Lines > Saved spell sets, "Edit sets" (beta chip): a working copy of the picked file.
    Rename, delete, new set, copy a set in from any character file (or duplicate one of this file),
    fill a new or existing set from the Suggested set (Buffs / Heals / Damage at the Lines tab's
    classes and level), and per gem: change (search of the player's spells_us.txt, only spells the
    Lines tab's classes scribe), clear, move up or down. Sets that hold the same spells or are one
    or two apart are listed with "Delete <second>". "N of 60 sets".
  - "Send to game file": disabled with no change or with a problem (60 limit; empty name; `=`, line
    break, control or non-Latin-1 character; a new or changed name over 15 characters; two sets with one name, case
    folded). One confirm over the review (deleted, renamed, gem N: old -> new, new sets).
  - The send (main/spellSetSend.ts), stopping at the first that fails: a character file of the
    folder's own listing; the game not running (the macro editor's scan; "cannot tell" refuses);
    the file's sha256 equal to what the editor loaded (a save in game refuses: "Load the file
    again"); the new text checked before any write; a forced copy of the whole file in the app's
    copies folder, read back; the file read again and still equal; temp file, flush, rename; read
    back (sets as sent, every byte outside `[SpellLoadouts]` unchanged), put back when wrong.
    Then: "Quit EverQuest fully and start it again to see the change ... not on a camp."
  - "Restore this copy" on each entry of the copies list: the copy's `[SpellLoadouts]` section line
    for line into the file, other sections as they are now; same guards and confirm; refused when
    the sets already match.
  - Writer: `shared/spellSetsWrite.ts`; working copy: `shared/spellSetsEdit.ts`; tests
    `tests/spellSetsWrite.test.mts` (no-edit round trip byte for byte on the plan's fixture and a
    gap fixture; rename re-sorts; delete; new set; 60 limit; CRLF and LF kept; other sections
    untouched) and `tests/spellSetsEdit.test.mts` (edits, review, problems, send and restore in a
    temp folder).
  - Defaults taken (owner questions below): restore puts back the sets only, not the whole file;
    slots 1..n in name order on every send (2026-11-30, owner: "I think it doesn't leave gaps?";
    measured: the owner's 4 files with sets, 95 sets, never had a gap after 39 in-game saves; no
    delete logged); name limit 15 (2026-11-30, owner: "use my longest today": "WSHDSHM: Combat";
    no longer name tried in game; a name the game already wrote is never refused); a set filled
    from a suggestion is named `<codes>:<Buff|Heal|DPS>` (`SH/EN:Buff`, `SH:Buff 2` when taken;
    codes in `shared/classShortCodes.ts`); Saved spell sets has one line on the game's Options >
    Automations > "Save Set"; the name fold is lower case by character code (the game's fold of
    `[ \ ] ^ _` and accented letters not measured); the gem picker uses the Lines tab's classes, not
    the character file's (no file names its classes); a set with all gems empty can be sent; a
    "fill" puts the suggestion first and empties the rest.
  - Not built: drag and drop of sets; a per-gem level check ("you cannot memorize this at your
    level"); the macro editor's original/last copies in the game folder (the copies live in the
    app's folder instead, P0). Drag and drop of gems and undo: built 2026-12-01 (next bullet).
  - 2026-12-01, the Saved Set Workbench and Suggested save (branch `spell-sets-workbench`; owner:
    "there are just way to many steps to go through", picked the clickable mockup's design B "since
    i can see the diff to the recommendation in 1 spot", "name the tabs Suggested | Saved Set
    Workbench | Spell Lines", "under Suggested, include the DIFF from option C"):
    - Panes renamed; ids `lines` / `sets` / `ref` kept.
    - The `sets` pane is the editor: file picker, "K of 60", Copies (dialog: Back up sets, copies,
      View, Restore, Copy as text); sets left (find, + New, Copy in from any character file,
      look-alike tags, ticks, Delete N sets);
      the picked set middle (name and counter, Duplicate, Delete, 14 gems: click to pick, x to empty,
      drag to swap); the palette right (Suggested Buffs / Heals / Combat / Pet from the same
      `suggestSpellSet` inputs, or All spells: the Spell Lines list at the level plus, with a search
      of 2+ letters, the classes' spells in spells_us.txt). Click a gem then a spell (or drop one): it
      lands and the pick moves to the next empty gem; a spell already in the set moves (one gem a
      spell, as the game's bar). New set from it / Fill "<set>" with it for a suggested kind.
    - Staged: every edit (and every save from Suggested) is held per character file in memory
      (`spellSetStageStore.ts`) with Undo (a typed name is one step), Undo all, and one sticky bar
      "N unsent changes / Send to game" on both panes; Send is the old confirm and main's write path,
      unchanged. A file the game changed under staged edits keeps the edits and the old stamp, so the
      send is refused as changed since read; Undo all then loads the newer read.
    - Suggested: name (prefilled `CL:Heal`) + Save as new set, Overwrite (the file's sets closest
      first), "Saved as" to rename after; the closest set of that file against the suggestion (−
      would go, + would come in, ↑ older rung, the same ones on one dimmed line; a list of swaps since 2026-12-01, Status) with "Overwrite
      <set>". It replaced the side by side compare; its picker keeps the stored choice and still
      lists every character file's sets.
    - Deviations from the mockup: the save box sits above the gem list, not beside it (the Buffs
      totals panel already takes the side); the left panel keeps the editor's Copy in (a set from
      any character file), which the mockup did not draw; a restore still writes at once behind its
      own confirm (the mockup staged it); the staged sets are lost on a restart (in memory, as asked).

## In-game tests (owner)

1. With the game and LaunchPad closed, change one gem id in a copy of a set by hand (after a
   backup), log in: does the set show the change? (Decides P2.)
   **Done 2026-11-29 (owner in game, the edit made by the agent on the owner's word: "why don't you
   change TestSet now live while i'm in the game and lets see").** `Drywrought_oggok_LO1.ini`,
   `SpellLoadout11` ("TestSet": Stamina 158 in gem 1, Alacrity 170 in gem 14), original backed up
   outside the game folder first. Results:
   - Edited while logged in (Stamina to gem 2), then another set loaded and TestSet again: gem 1.
     The game does not re-read the file live.
   - Camp to character select and back: the gems on entering are the ones last memorized, not a
     set, so a set must be LOADED to test. After a camp, another set then TestSet loaded: the old
     value. A camp does not re-read the file.
   - Full quit and a fresh start of the game, then another set and TestSet: Stamina in gem 2. **The
     game reads the file at startup.**
   - Second edit (gem 2 to gem 3) while running, then a camp and TestSet loaded: gem 2. Confirms a
     full quit is needed (owner: "a full quit is required for that feature").
   - The game never wrote the file over the edits: no rewrite on load, camp or quit (the file's
     time stayed at each edit). It writes the file when a set is SAVED.
   So a write-back (P2) works only with the game fully closed (the macro editor's rule), and must
   still expect the game to write its own copy over the file on the next in-game save.
2. While logged in, save a set, then look at the file's time: written at once, or later?
3. Does Copy UI Settings, "Loadouts", copy spell sets?
4. How many gems does a character really have at a level (the file always writes 14)? **At 50: 14** (owner's screenshot, 2026-11-29: Alacrity in gem 14). Lower levels unmeasured.
5. Save a 61st set: what number does the limit message say?
6. `/memspellset <index>`: is the index the file's slot number (name order)?

## Open questions (owner)

- P2 at all? Answered 2026-11-30: "get issue 13 done"; built as beta (P2 above).
- P2 defaults: answered 2026-11-30. Restore the sets only ("Whatever you think is best"); no gaps,
  1..n; name limit the owner's longest (15); gem picker by the Lines tab's classes ("a spell set
  is usually for a specific grouping").
- P2 in-game tests owed: (a) with the game and launcher closed, rename a set, change a gem and
  delete a set in the editor, Send, start the game, load the changed set: are the gems right and
  the deleted set gone? (b) Delete a set in the middle (the sets after it move up a slot),
  send: does the game list every set and re-save cleanly? (e) A name longer than 15 characters
  saved in game: does it keep it whole? (raises the editor's limit) (c) Restore a copy, start the game, load a
  restored set. (d) Save a set in game after a send: does the game keep the editor's other sets?
- Should the Lines tab's level box also look ahead past the cap (Kunark spells before Dec 8)?
- P1's three questions, settled by the agent on the owner's word (2026-11-29: "use your best
  judgement, going to sleep"):
  - Spell ranks seen in the log: were left at base for 0.1.60; built 2026-11-30 (P1 above). Still
    solo (no party buffs). Ties go to the newer rung (mana and cast time are not scaled by rank).
  - Spells not seen in the spellbook stay in place, marked, never sorted down: "not seen" is not
    proof the spell is missing.
  - No `/outputfile spellbook` how-to: no sample of the file exists and nobody asked.
- Data oddities P1 found in `spellLines.json`: settled 2026-11-30 (branch `spell-lines-data`,
  pinned in `tests/spellLinesOddities.test.mts`).
  - Cannibalize in the damage tables: fixed in `spellMetrics.countsAsFigure`: a `Self` spell's
    Decrease Hitpoints is the caster's cost (all 16 such lines: Cannibalize I-IV, Mana Conversion,
    Modulation, the Lich / Dark Pact family). No figures, so out of DD and DoT for every class.
  - Form of the Bear and Blessing of Temperance as heals: fixed, two rules. A flat 1-a-tick
    increase is a rider (the client reader's floor; re-files Form of the Bear, Illusion: Troll,
    Phantom Leather to buff; overturns the spellbook test that pinned Bear Form as `hot`). A flat
    Increase Hitpoints beside an Increase Max HP of the same number is the buff's fill, not a heal
    (`maxHpFillLines`: Temperance, Blessing of Temperance, Harnessing of Spirit).
    2026-11-30 (owner: "Regens that last less than a minute by default feel more like temp heals
    than buffs ... use your idea"): the rider needs a buff that lasts. A tiny flat regen is a rider
    only when its base duration is a minute (10 ticks) or more, or permanent; under a minute it is a
    heal over time (`spellMetrics.isRegenRider`, wiki and client paths). Moves no catalog spell today
    (the three last 36m, 2h24m, permanent); pinned in `spellLinesOddities.test.mts`.
  - Movement split: not a defect for SHM, DRU, RNG: the Shrew spells are 30% plus Ultravision,
    a different buff from Spirit of Wolf / Bih`Li. BST's merged line said Shrew replaces SoW: split
    in the generator (`CORRECTIONS`, `bst-shrew`).
  - Two "Direct heal line" names: not a defect. 27 line names are shared across classes (same
    family, each class's own rungs); the Lines tab's class chips tell the two tops apart.
  - In no line: Blast of Cold (wizard cold nuke line, L1) and Garrison's Mighty Mana Shock (magic
    nuke line, L18) added by `CORRECTIONS`; damage checked between the neighbours. SHM's
    McMerin's Feast renamed to the catalog's Cannibalize II. Promised Renewal (delayed 5000 heal),
    Feedback (the enchanter's only DS) and Elnerick's Entombment of Ice (nuke plus root) left as
    one-offs: the research files them standalone on purpose.
  - Banish Undead #1 DD: fixed in `bestSpells`: a target type that names a kind of creature
    (Undead, Animal, Plant, Summoned, Construct/Elemental, Uber Giants, Uber Dragons) sets
    `onlyHits`; such rows rank after every general row in either sort direction and say "undead
    only" on the Leveling tab. The suggested set skips them unless its Undead box is ticked
    (2026-11-30, owner: "Maybe a checkbox for undead since someone could go to unrest and then lower
    guk right?"): then undead-only rows compete on their figures ("DD #1, undead only"); other
    one-creature kinds stay out. Off by default, in memory like the typed level, shared with the
    overlay and Fill (`spellLinesPicks.ts`).
  - Left: 24 more line members whose names the catalog no longer has (spelling drift such as
    `Torbas Poison Blast` vs `Torbas' Poison Blast`, rogue poisons, teleports): a separate pass.

## Status

- 2026-12-01: every branch named below is merged into `main_community`. Community 0.1.60
  shipped the 2026-11-29 ones; 0.1.61 (2026-11-30) shipped the 2026-11-30 ones, the editor as
  beta. "Not yet seen on screen" and the in-game tests owed still stand where they say so.
- 2026-11-29: measured; P0 Lines tab and the Saved spell sets pane built on branch
  `spell-lines-ref`; merged, shipped in 0.1.60, not yet seen on screen.
- 2026-11-29: P1 built on branch `spell-set-suggest` (suggested Buffs / Heals / Damage set on the
  Lines tab, spellbook marks, saved set compare); merged, shipped in 0.1.60, not yet seen on screen.
- 2026-11-29: Spell set overlay (beta) built on branch `spell-set-overlay`; merged, shipped in
  0.1.60, not yet seen on screen: the Lines tab's suggested set over the game, read only, off by default. Wiring: kind
  `spellSet` (shared/types.ts, overlayLabels.ts "Spell set (beta)", overlayCategories.ts, the
  OverlayToggleList row, main/store.ts default, main/overlayLayout.ts own spot at the left edge,
  overlay/main.tsx). The main window writes the three sets (shared/spellSetOverlay.ts) from
  `suggestSpellSet` with the tab's classes (the Loadout pin) and level (the tab's typed level,
  now shared through features/spells/spellLinesPicks.ts), via SpellSetOverlayPublisher mounted
  in AppCelebrations while the overlay is open. Buffs / Heals / Damage is the header's picker.
- 2026-11-30: ranks the log has seen applied to the suggested set and the compare (branch
  `spell-set-ranks`); merged, shipped in 0.1.61, not yet seen on screen.
- 2026-11-30: P0 backup built on branch `spell-set-backup`; merged, shipped in 0.1.61, not yet seen
  on screen: dated whole-file copies in `<userData>/spell-set-backups/` (first copy kept forever, newest 20 after it), made
  when a file's sets change; Back up sets, the copies list, a copy's sets viewed against the file.
  Read only toward the game.
- 2026-11-30: P2 built on branch `spell-set-editor` (owner: "get issue 13 done"), beta, not yet
  seen on screen: the spell set editor on Saved spell sets (rename, delete, new, copy in, fill from
  Suggested, gems), Send to game file with the macro editor's guards and a forced copy first, and
  Restore this copy. Merged, shipped in 0.1.61 as beta. Never run against a real game folder;
  in-game tests (a) to (d) owed.
- 2026-11-30: the Lines tab renamed Spells > Spell sets on branch `spell-sets-tab` (owner: "sure
  spell sets"): the first pane is "Suggested set", the suggested set on top and the newest rung of
  each line below it under "Newest version of each spell line"; Saved spell sets is the second
  pane. View id `spellLines` and the test ids kept. "The Lines tab" in older notes here is this tab.
  Merged, shipped in 0.1.61.
- 2026-11-30: files named by class combo on branch `spell-sets-loadout-names` (owner: "instead of loadout # can we put the class combo in 3 letters"); merged, shipped in 0.1.61, not yet seen on screen: `SpellSetFile.classes` from the newest self `/who` row before the file's (or its `UI_` twin's) last write, guarded by a 6-hour gap, another loadout's write and a level ding at or below the row's level (`shared/spellSetLoadoutClasses.ts`; the log read once, then only what was added, `main/selfWhoLog.ts`). Inferred, not measured: whether the game writes a loadout's files only while it is played is not proven (on 2026-11-29 a level 2 to 9 loadout was played 19:23 to 20:27 and no file was written then). "loadout N" stays where no row qualifies.
- 2026-11-30: the local conflict map built on branch `buff-conflict-map`; merged, shipped in 0.1.61,
  not yet seen on screen: blocked-spell pairs from the player's logs
  (`<userData>/buff-conflicts-seen.json`, `src/shared/buffConflictsSeen.ts`) are conflicts for the
  Buff set, Fill from Suggested and the overlay feed, in both tiers. Matched by name always; by line
  only where one of the pair has no client view (no spell file), since two rungs of one line can
  stack differently (branch `infusion-stacks`, merged, shipped in 0.1.61).
- 2026-11-30: the Spirit line's measured blocks (branch `spirit-line-fix`), then narrowed on branch
  `infusion-stacks`: only Harnessing of Spirit blocks Strength, Dexterity and Talisman of Altuna,
  matched by name; Infusion of Spirit stacks with them (owner's log 2026-11-22). Merged, shipped in
  0.1.61.
- 2026-11-30: Compare a saved set is a side by side on branch `spell-sets-compare` (owner: "put the
  same spells across from each other ... and dim them"): `pairSavedWithSuggested` matches by spell
  (same name, then an older rung `compareSavedSet` finds, then a folded rank suffix), matched rows
  first and dimmed, older rungs marked "upgrade to", then what only one side holds; a summary line
  on top. Merged, shipped in 0.1.61; not yet seen on screen by the owner.
- 2026-11-30: the Loadout tab folded into Spells > Spell sets on branch `spell-sets-merge` (owner:
  "loadout and spell set should be combined into 1"). `suggestSpellSet` is the one set computation:
  Pet chip (`SuggestPaneKind`, the tab's own; the overlay and Fill keep the three kinds), cast gem
  figures, and on Buffs / Pet the totals, stacking line, group share and left-out list
  (`shared/spellSetBuffSide.ts`, UI `SuggestedBuffSide.tsx`). Simulate upgrade moves figures and
  totals only. Stored `spellLoadout` opens `spellLines` (`appViews.ts RETIRED_VIEWS`). Merged,
  shipped in 0.1.61.
- 2026-11-30: one set of inputs for the tab, Fill and the overlay on branch `dedupe-hooks` (owner:
  "finish the spell duplicates cleanup"). `useSpellSetSuggestInputs` (data, level, cap, ranks,
  known spells from the log and the saved-set files, stacking rows, seen pairs, Undead, group) and
  `useSpellSetLevel` (`spellSetLevel.ts`: typed, else the log's, else the cap; always within 1..cap)
  in `features/spells/`. What moved for players: Fill marks "not seen" from your saved sets too;
  Fill and the overlay solve Buffs with the tab's group (`spellSetParty.ts`, one value per window);
  a typed level left above a lowered cap reads as the cap on the tab and Fill, as on the overlay.
  Merged, shipped in 0.1.61.
- 2026-11-30: duplicate spell arithmetic made one on branch `dedupe-calc` (owner: "the more
  accurate code should remain"). Client `calc` codes: one table, `shared/spellCalc.ts`, read by
  figures, stacking and the resist estimator; each code checked against the catalog's two-point
  ramps on the owner's install (1..99 x level, 109 L/4, 110 L/5, 119 L/8, 121 L/3, 139 (L-30)/2
  above 30, 111..114 EQEmu offsets, 107/108 unknown; flat codes ignore `max`). Wiki ramps: one
  reader, `spellPoolLine.ts rampAt` (any number of points, `@L`, step truncated). The regen minute:
  one constant, `spellMetrics.ts REGEN_MIN_TICKS`; an unknown length counts as lasting on both paths.
  Moved: 23 stacking pairs (Tashani over Crission's Pixie Strike, Cassindra's Chorus of Clarity over
  Chant of Clarity), Chloroplast and Pack Chloroplast figures above 50, three wiki-ramp figures by
  under a point a tick, Skin Like Wood's HP and AC grants now read, and the resist estimate's
  debuff amounts on 22 spells now grow with level (Ro's Fiery Sundering 30 -> 40 at 50). Merged,
  shipped in 0.1.61.
- 2026-11-30: one newest-rung rule and one fold on branch `dedupe-rungs` (owner: "finish the spell
  duplicates cleanup ... the more accurate code should remain"); merged, shipped in 0.1.61, not yet
  seen on screen.
  `shared/spellRungs.ts` (was the Utility pane's file; the pane and its HEADINGS had no user since
  the Loadout tab went) holds `supersededKeys` and `forwardLadder` (built once per catalog). The
  Spellbook's Newest only now reads it: castable by a class on screen at today's level cap (no
  level box there), the same-line rule; the combat set's own `replaces` reading is gone (its rows
  are already the Lines list's). The same-line rule skips a SET line (`UnlockSpell.lineSet`,
  `spellLines.json ladder: false`): the Lines list now shows every Ring, Gate, Enchant metal and
  summoned stone, not only the highest. Main's `dedupeByName` folds same-message pages the client
  cannot choose between (11 names, 8 with the client), so the catalog is one row per name and
  nothing downstream folds again. Suggested sets unchanged in the 10 combos measured.
- 2026-11-30: spell names have one key on branch `dedupe-names` (owner: "you decide on spell
  names"; audit items 4, 5 and 9): `spellCanonKey` in TS and `spell_canon_key` in the engine give
  the same key (apostrophes dropped, rank word in any case), stored keys from older builds are
  re-folded on read, and the client spell file's columns have one table
  (`src/shared/spellsUsColumns.json`). Rules in `agent/BRANCH_NOTES.md`, Spells. Merged, shipped
  in 0.1.61.
- 2026-12-01: the class combo labels REMOVED on branch `spell-sets-owner-1201` (owner: "i didn't
  realize the classes were not in the files... go back to showing loadout 1 2 3 4"). Decision: a
  character file is "loadout N" everywhere (file picker, Compare a saved set and its header, the
  editor's copy-from list). Reason: the game writes no class into a loadout file, so the combo was
  inferred from the character's own `/who` rows and file write times, and on the owner's install it
  named Drywrought's file WAR/MNK/NEC, not what he plays on it. `shared/spellSetLoadoutClasses.ts`,
  `main/selfWhoLog.ts`, `SpellSetFile.classes` and their tests are gone; nothing else used them.
  Do not infer a loadout's classes again without a source the game writes.
- 2026-12-01: the tab keeps its picks on branch `spell-sets-owner-1201` (owner: "when i swtch tabs
  i'm losing my selections on the Suggested set"): `spellSetsViewPicks.ts` holds the open pane, the
  kind, Simulate upgrade, the compared set, Left out open, Only spells in a line and the Saved pane's
  file in localStorage, so a pane or tab switch and a restart keep them. Not yet seen on screen.
- 2026-12-01: "Newest version of each spell line" moved to its own third pane, "Spell lines", on
  branch `spell-sets-owner-1201` (owner: "way too much information on 1 tab ... side/by/side or a
  different tab?"; a pane, since side by side would crush both). Classes and level drawn on the
  Suggested set and Spell lines panes (one value each, shared); not above the pane tabs, since
  Saved spell sets reads no level. Suggested set explainers cut to one line each. Not yet seen on
  screen. The Saved spell sets pane's look and the editor workflow waited on the owner's pick of the
  clickable mockups (2026-12-01): design B, built on branch `spell-sets-workbench`.
- 2026-12-01: the Saved Set Workbench and Suggested save on branch `spell-sets-workbench` (P2
  above, last bullet): panes Suggested | Saved Set Workbench | Spell Lines, no Edit sets step, edits
  staged with Undo until Send, the closest set's diff and one-click save on Suggested. Seen in the
  hidden-window probe (fake EQ folder, temp userData); not yet seen by the owner; in-game tests (a)
  to (d) still owed.
- 2026-12-01: the Buff set keeps what you put up and keep, on branch `spell-sets-buff-duration`
  (owner: haste and regen "more like combat buffs"; Form of the Bear "only gives 1 hp"). Buffs only
  (`spellSetBuffSide.ts`): a buff lasting under 20 minutes cast at the level (`durationMsAt`: client
  formula, else the page; 2 minutes a level below 10) and an illusion worth under 40 are left out
  with the reason. WAR/MNK/SHM at 50: Alacrity, Chloroplast and Form of the Bear out; Resist Cold,
  Fire and Poison in; Combat keeps Alacrity (Haste) and Chloroplast (Regen). Not yet seen on screen.
- 2026-12-01: damage shields in Combat on branch `spell-sets-combat-ds` (owner: "damage sheilds
  can be combat but lower priority"): the last role, after pet, a gem only when round 1 and the
  other roles have theirs; ahead of damage round 2. `spellCombatRoles.ts shieldRole`. DRU 50 Legacy
  of Spike, MAG 50 Shield of Lava, RNG 50 Shield of Brambles; NEC, CLR, SHM unchanged. Not yet seen
  on screen.
- 2026-12-01: the Suggested pane's closest-set diff as a list of swaps on branch
  `spell-sets-diff-swaps` (owner: "perhaps highlight the spell that's being recommended to change"):
  one change a row, "your spell → suggested spell", older rungs first, then plain pairs in suggestion
  order, then add / drop; the incoming spell highlighted; no spell twice; header "To match the
  suggestion, change N spells in <set>:"; shared spells on one collapsed line. `spellSetSwaps.ts`.
  Seen in the hidden-window probe; not yet seen by the owner.
