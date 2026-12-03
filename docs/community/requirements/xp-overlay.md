# xp-overlay: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19). The
overlay's design record is the header of `src/renderer/src/overlay/XpOverlay.tsx` (JOS-195, JOS-288,
JOS-332); the session marks are `src/main/sessionMarks.ts` and `src/shared/sessionSegments.ts`.

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-02 | player (Reddit, Chuck_T_Bone; filed by the owner as fork #16) | "I would enjoy being able to have a button that says start new session or log. Fresh so I can start tracking my motes/xp from that point. With out having to start a fresh log then relog" | built 2026-12-02 (branch `issues-15-16`), not yet seen on screen: a New session button (⚑) in the XP overlay's title bar, unlocked only, like the zone meter's. It presses the app-wide session mark (the same one as the Loot bar and the zone meter: one click splits the loot ledger, the meter and now the session). `Session` and `Zone + Session` start at the later of the newest press and the last login (`timeslice.ts sessionStartOf`), in the XP overlay, the Stat line, the Overview Motes and Coin cards, and the Leveling, Loot and AA slices. A window on another slice moves to `Session` on the press. Marks are not stored, as before: a relaunch of the app goes back to the login. |
