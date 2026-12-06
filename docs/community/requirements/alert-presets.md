# alert-presets: what was asked for

Every request the Alerts tab's ready-made presets (Suggest alerts, `src/shared/alertGroups.ts`) have
taken, newest at the bottom. Read it before changing a preset's trigger; nothing listed here is
removed or narrowed without the owner's word (RULES.md, rule 19). A preset a player already added is
moved only by a step in `src/main/data/alertDefMigrations.ts`, and only while it is still the copy
the app wrote.

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-06 | owner (Malkil's log audit) | The "Tell received" preset never fires on the player's own AFK auto-reply echo (`You told Drywrought, 'Malkil tells you, 'I'm busy right now.''`), with a migration for saved copies of the preset if needed. Then: "AFK is not a MUTE mode": every incoming tell still fires, AFK or not; only the outgoing echo stops matching. | built 2026-12-06 (branch `spells-classes-1205`): the pattern is a one-word sender after the timestamp, `\] [A-Za-z]+ tells you, '` (was `\] .+ tells you, '`). Across both players' logs and archives 1,713 tells have a one-word sender; the rest are that echo and two NPCs speaking in the present tense (`Merko Quetalis`, `*Inte Akera`), which the preset's own note already said it does not cover. Migration step 4 moves a stored copy still holding the old pattern, keeping its sound and cooldown. Tests: tests/alertTellReceived.test.mts (a tell while AFK fires; the echo, outgoing tells, channels and NPC speech do not). |
