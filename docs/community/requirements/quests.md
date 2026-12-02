# quests: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

Plan, data sources, prior art and phases: `../plans/2026-12-01-quests.md`.

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-01 | owner | "what do you think about building out the kunark epics tracker progress sort of like with sky quests?" | planned: Q5 (epics view in the Sky tab's style) |
| 2026-12-01 | owner | "we could create mockup's based on what we know from the current epics right? and then we can just not show it yet, and when the epics are relasesd and people start updating wiki we can get that stuff updated right?" | mockups done (epics, then the Quests area); hiding until launch planned: Q5 F5.2 (era registry), launch-day check F5.3 |
| 2026-12-01 | owner | "What if we built out a QUESTS are that allows someone to: 1. lookup a quest 2. know where to go to start a quest and what to say 3. have a graph like diagram showing them what has to be done first and next etc 4. items required show up and are clickable to view them with something like (crafted) or (Purchased) or (quest reward) 5. this way, it doesn't matter what the EPICS are, if someone puts it in the correct quest format on the wiki, we'll have it already built in ?" | planned: 1-2 and 4 in Q1, 3 in Q2, 5 as decision D3 |
| 2026-12-01 | owner | "they'll also need to know what zone information and factions and all that jazz" | planned: Q1 F1.3 (zone info, faction gates with current standing, factions moved) |
| 2026-12-01 | owner | "and if needed, we can run each quest through Haiku to have it generate a JSON heirarchy of steps requirements items etc or something" | planned: Q4 (Haiku subagents during the refresh, not the API; schema, validated, gold set first) |
| 2026-12-01 | owner | "this would be a 1 time during each wiki delta scrape and extra3ction to our cache right, not every time someone neeeds to see the quest" | answered yes and taken as decision D2: once per refresh, only changed pages, keyed by page revision, committed; the app never calls an AI |
| 2026-12-01 | owner | "write up a full phase doc with featuers and tasks under them for this" | done: `../plans/2026-12-01-quests.md` (Q0 to Q6) |
| 2026-12-01 | owner | "FYI most quests are NOT this detailed" (of the SoulFire forum guide he handed over) | recorded: the guide is a cross-check only, never shipped data; steps fall back to checklist, AI pass, then an item-only list (question 10) |
| 2026-12-01 | owner | "also look at other open source implementations like Eye of Zodd, EQL Buddy, etc etc" | done: plan's prior-art section, `../plans/2026-12-01-quests/prior-art.md` (Eye of Zomm, EQBuddy, SEQO, WarCounsel and others) |
| 2026-12-01 | owner | On the prior-art scope: "i meant how they show users quests". | done: prior art written presentation first, with UI patterns mapped to phases |
| 2026-12-01 | owner | "we only want to extract info from EoZ or eqlwiki for our app though, p99 an allakhazam are OLD" | decision D1: quest data from eqlwiki (cache, delta) and the Eye of Zomm pack only; other sites appear only as UI references |
| 2026-12-01 | owner | "By haiku I meant you run a sub agent as haiku not the api endpoint...." | decision: Q4 F4.2 runs Haiku subagents (Agent tool, `model: haiku`) in the refreshing agent session; no API key, no script or app calls a model |
