# Potion buff tracking

| Date | Requested by | Request | Status |
| --- | --- | --- | --- |
| 2026-12-05 | user | Shield of Lava is checked but missing from active buffs when applied with a potion outside a Magician loadout. Recognize the logged landing and track the received buff without inventing its caster. | Implemented locally on `fix-potion-buff-tracking`; parser and fold tests pass; not merged |

Verified: Ro's Breath grants Shield of Lava instantly and the log prints only `You are enveloped by lava.`; the catalog incorrectly says `in lava`. Kilva's Skin of Flame takes ten seconds and prints a named cast line, so it already satisfies the tracker's cast-anchor requirement. The user corrected their comparison from Ro's Breath to Kilva's Skin of Flame.

The message correction is implemented and its parser regression passes (fails as unknown without it); 134 scoped Node tests and scoped ESLint pass. The user authorized completing the fix on 2026-12-05: accept clearly identified beneficial self landings with unknown caster. Such landings must not be attributed to self or pooled into self-cast duration learning.

Evidence fixtures were extracted from Nullywully's log through `tests/fixture-scrub.mjs`: `shield-lava-cast.log` covers Nov 6 12:45:49-52; `shield-lava-potion.log` covers Dec 5 00:22:00-04.

Final validation: `cargo +stable test --offline -p eqlog -p fold` passed (1074 tests, 3 ignored); targeted regressions failed with the old behavior and pass with the fix. Typecheck is blocked by existing ONNX typings, and Rust factoring reports existing violations in `turnins.rs` and `foldsink.rs` with none added here. The worktree remains separate; no PR or application rebuild has been made.
