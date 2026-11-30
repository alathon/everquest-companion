# spell-sets: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

Plan, measured file format and the in-game tests owed: `../plans/2026-11-29-spell-sets.md`.

The reporter's words, as filed (fork #13, 2026-11-29): "Is it possible to add a spell set editor?
The current system is so clunky, I have way too many spell sets saved, and often I save over
important spell sets by accident. Also, with reincarnation, it's time consuming finding the most
recent buffs, damage spells, etc. If there's a way to suggest spell sets for the current level, or
just a reference with the spell lines showing the most recent spells you can memorize, it would be
very helpful."

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-11-29 | player (fork #13) | A spell set editor: "The current system is so clunky". | open: P2 in the plan, waits on owner ruling and in-game tests |
| 2026-11-29 | player (fork #13) | "I have way too many spell sets saved": see and tidy them. | built 2026-11-29 (branch `spell-lines-ref`), not yet seen on screen: Spells > Lines > Saved spell sets lists a character file's sets by name with their spells, and names the sets that hold the same spells or are one or two apart. Read only |
| 2026-11-29 | player (fork #13) | "often I save over important spell sets by accident". | built 2026-11-30 (branch `spell-set-backup`), not yet seen on screen: the app keeps dated copies of each character file in its own folder (never the game folder) whenever the sets change, the first copy for good and the newest 20 after it; Spells > Lines > Saved spell sets has Back up sets, the list of copies with date and set count, and a copy's sets shown against the file now. No restore into the game file yet (P2). The game's own Options > Automations > "Save Set" confirmation is still worth telling the player (measured in its UI files, not tried) |
| 2026-11-29 | player (fork #13) | With reincarnation, finding the most recent buffs and damage spells takes too long: "a reference with the spell lines showing the most recent spells you can memorize". | built 2026-11-29 (branch `spell-lines-ref`): Spells > Lines tab, newest rung of each line at the level, by job, classes merged, next rung named. Not yet seen on screen |
| 2026-11-29 | player (fork #13) | "suggest spell sets for the current level". | built 2026-11-29 (branch `spell-set-suggest`), not yet seen on screen: see the owner's rows below |
| 2026-11-29 | owner ("build what we can") | Build the parts that need no game write. | in progress: P0 |
| 2026-11-29 | owner, for the player | "he wants to be able to say 'givve me the best Reincarnate buff set' or something and it give me the best for his level", "and also he wants it to recommend so he can manually pick it". No game write. | built 2026-11-29 (branch `spell-set-suggest`), not yet seen on screen: Spells > Lines, "Suggested set" Buffs / Heals / Damage for the tab's classes and level, up to 14 gems best first with level and line, Copy as text; a saved set compared against it names its older rungs ("Healing -> Greater Healing"). Read only. 2026-11-30 (branch `spell-set-ranks`), not yet seen on screen: spells valued at the rank the log saw; an upgraded older rung worth more than the newer one takes the gem ("DD #1, rank IV seen") and the compare keeps it |
| 2026-11-29 | owner (review) | Where the app knows the player's spellbook, mark the spells he has and flag a suggested spell "not in your spellbook"; with no spellbook known, suggest by level and class. | built 2026-11-29 (branch `spell-set-suggest`): no spellbook dump is read yet, so the evidence is the log (memorized, sets, casts) and the character's own saved sets; a gem with none is marked "not seen in your spellbook", never dropped. Nothing known: no marks |
| 2026-11-29 | owner, for the player | "make this weird overlay spell thing for that guy as in beta also"; on the marking: "just the word beta somewhere". | built 2026-11-29 (branch `spell-set-overlay`), not yet seen on screen: an overlay "Spell set (beta)", off by default, showing the Lines tab's suggested set (gem number, icon, name, level) for the tab's classes and level, Buffs / Heals / Damage picked in its header. Read only |
