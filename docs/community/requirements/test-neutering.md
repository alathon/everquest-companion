# test-neutering: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19). Rows
before 2026-10-10 were gathered that day from agent notes and the branch history.

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-10-07 | owner | The TEST build updates itself from the fork's Releases page and never from the official app. | built |
| 2026-10-08 | owner | Installing works from an older TEST build, from the official app, or both, keeping settings. | built |
| 2026-10-09 | owner | Nothing in the app points a user at the stale official app; the original is credited and labelled "no longer updated". | partly built (What's new, Thanks); full link sweep open |
| 2026-10-09 | owner | What's new carries an entry for every test build, test.1 onward. | open |
| 2026-10-10 | owner | Each release's notes list only what changed since the previous one. | built (publish-release.sh guard) |
| 2026-10-18 | owner | Credit the wiki's licence: eqlwiki.com's About page licenses its text CC BY-SA 4.0 and asks reusers to credit "EverQuest Legends Wiki" and keep the reuse under CC BY-SA 4.0. The README Thanks section and Preferences -> Thanks already credit eqlwiki.com but name no licence ("add the credit but i swear it has something"). Fork-only text (owner: the attributions we changed live on the fork only), so it sits with the fork's own Thanks text and is not filed upstream. | asked |
| 2026-10-18 | owner | Fix the stale UI specs if it is quick, otherwise leave them: "i know the app work and i know we changed some visual positioning and thats ok". | built for the TEST build (the runner skips feedback, telemetry and spells-gate with the reason; What's new measures to the last link); maps left red as a stale spec |
| 2026-11-19 | owner | Name the builds Community Edition instead of TEST: "We should also probably start naming our builds as Everquest Legends Companion CE (Community Edition) or some nonsense instead of test ... test makes it sound like it's not a real version". | planned, no code yet: plans/BASICALLY_DONE/2026-11-19-own-project.md part 2 (what existing installs depend on, the levels of rename, the corrected steps). Waits on the owner: the name, how deep it goes, the version scheme, staged publishing |
| 2026-11-23 | owner | Go ahead with the rename to Community Edition (CE), with whatever install test it needs. | built, Level A: players see EQ Legends Companion CE; appId, exe name, package name, settings folder, `channel: test` and `test.yml` stay frozen; the next version is plain 0.1.55; installer `everquest-companion-ce-Setup-<version>.exe`. Install mechanics rehearsed under a throwaway identity (plans/BASICALLY_DONE/2026-11-19-own-project.md). First real release not cut |
