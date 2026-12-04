# Combat proc counting

| Date | Requested by | Request | Status |
| --- | --- | --- | --- |
| 2026-12-05 | user | Count one AoE proc activation once for PPM, rather than counting every target hit; Lightning Strike is the reported example. Preserve total damage and distinct repeat activations. | implemented on `fix-aoe-proc-count`; regression and fold-crate tests pass; not merged |

Regression evidence: `tests/fixtures/aoe-proc-lightning.log` is Nullywully’s Dec 5, 2026 log from 00:11:51 through 00:12:24, extracted through `tests/fixture-scrub.mjs`. It contains six manually cast Lightning Strike hits and eight castless hits across three inferred activations. Proc damage is 2,309; total Lightning Strike damage is 3,719.

Counting policy: for catalog-known area spells, group target effects at the same timestamp; repeated hits on a target provide evidence of additional activations. Preserve every damage/heal amount. The log has no activation ID: identically named mobs and multiple activations hitting disjoint target sets within one second remain ambiguous.

Validation: `cargo +stable test --offline -p fold` passed, as did the 15 selected Node checks and `git diff --check`. General TypeScript/lint checks remain blocked by existing installed ONNX/MUI/ESLint mismatches; Rust factoring reports existing violations in `turnins.rs` and `foldsink.rs`, with none added by this fix. The branch is kept separate pending a green integration gate.
