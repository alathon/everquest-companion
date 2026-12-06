# engine-checkpoint: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19). The
plan, the measurements and the owner's answers in full are in
[../plans/2026-12-05-engine-checkpoint.md](../plans/2026-12-05-engine-checkpoint.md).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-05 | owner (fork #20, perf-main-stall.md) | "we shouldn't be rereading the entire log if we can help it, for anything, ever"; the engine resumes where it left off instead of reading the whole 99-480 MB log at every launch. Asked with it: "As long as there is no negative wouldn't this require us to keep our own log or summary on disk? And what about things that need to do a 1 time te analyze like new features?" | in part: P0 (every fold input that is not the log, and the key) and P1 (the whole fold state saved and restored, proven equal to a full read on committed logs and the owner's 99 MB log) on branch `engine-checkpoint-1205`; not wired into the app (P2) |
| 2026-12-05 | owner (A1) | Build P0 to P2: "ok". | P0, P1 built; P2 next |
| 2026-12-05 | owner (A3) | One full read after every update: "is this engine checkpoint trying to eliminate reading the log on launch? if so, then sure 1 full read at launch is fine". | standing: the engine stamp in the key makes an update one full read |
| 2026-12-05 | owner (A4) | Every fight's full detail in the checkpoint: "that's fine, as long as it doesn't go into the archives unless it must, we should have summarized data for each archived log right?" | standing: the checkpoint is for the live log only and is deleted when that log is archived; archives keep their own summaries |
| 2026-12-05 | owner (A5) | "i don't want to lose functionality so whatever makes us not lose". | standing: the checkpoint holds the whole fold state (no summaries-only mode) |
| 2026-12-05 | owner (A6) | The format: "start with plain JSON". | built: JSON, with a header naming the codec so another can follow |
| 2026-12-05 | owner (A7) | When to write: "end of launch, we can't control when someone quits, and when i want to quit i don't want to wait for something to run". | standing: written once at the end of the launch read (P2), never at quit |
| 2026-12-05 | owner (A8) | Dev builds verify every resume with a background full read. | open (P2): dev only |
| 2026-12-05 | owner (A9) | Where it shows: "performance panel; users just want to play EQL and this shouldn't burden them". | standing: no message to the player; anything shown goes in the performance panel (P2) |
| 2026-12-05 | owner (B1) | A binary format later, postcard + zstd (`../audits/2026-12-05-checkpoint-binary-format.md`), "as long as we are not sacrificing on too much performance here". | open: after P2, measured against the JSON numbers |
