# perf-main-stall: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-10-20 | owner | "review the application as a whole ... what's making it feel slow and also how we can improve that": the performance review found the first Gear visit held the main process 204 ms (every window's IPC, overlays included) and a 65 ms synchronous cache write on main. | built (gear index sliced and prewarmed 5 s after launch: lag 204 to 25 ms; the resist worker writes its own cache) |
| 2026-12-04 | Badgley13 (fork #20), owner ("a real issue to look into") | The cursor overlay freezes for 1 to 2 s and then jumps; the perf panel spikes (event loop 770 ms, main 4% and +180 MB) and says something else on the machine holds the loop, with the game closed and in safe mode. Find the cause in the app or prove it is outside. | in part on branch `issue20-event-loop`: the panel's verdict was wrong (CPU% is a share of all cores, so 4% is most of one core); it now splits the worst stall into main CPU and GC time and logs stalls of 500 ms+ to slow-reads.log; the faction evidence read is kept for a quiet log and shared by asks in flight. The reporter's own stall source is not yet known (reply asks for a slow-reads.log from a build with this). |
