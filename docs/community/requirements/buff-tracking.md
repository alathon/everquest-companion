# buff-tracking: what was asked for

Every request this feature has taken, newest at the bottom: which buff and debuff landings the
Buffs tab and the two timer windows draw, and as whose. Read it before changing the landing gate
(`engine/crates/fold/src/modules/buff_landing.rs`) or `src/shared/buffTrust.ts`; nothing listed
here is removed or narrowed without the owner's word (RULES.md, rule 19). The older rules (cast
anchors, the externals allowlist, the proc gate) predate this file and live in `buffTrust.ts`'s
header.

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-04 | owner, on fork PR #23 by alathon | Asked "show buffs that land on you with no cast line (potions, clickies, and buffs strangers cast on you) as 'Unknown source' in the Buffs tab and buff timer windows?", the owner answered: "it sounds reasonable? if you agree lets implement it". | built 2026-12-04, branch `pr23-unknown-source-1204`, not seen on screen: a lone beneficial landing on you that no cast line anchors draws as caster `Unknown source` (engine `admit_landing` case 4); the row never reads or teaches a learned duration; the Buffs tab card and the timer windows name the caster. Tests: `engine/crates/fold/tests/potion_buffs.rs`, `apostrophe_anchor.rs`, e2e `buffUnknownSourceSteps.mts` |
| 2026-12-04 | the coordinating session, on the owner's go above | On by default, with a setting to turn it off next to "Only track buffs and debuffs I check", stored like it and reaching the timer windows, so a player who wants the old "you and nobody else" behaviour can have it. | built 2026-12-04, not seen on screen: Buffs tab switch "Show buffs from unknown sources" (`buffTrust.unknownSource`, default on), an engine input, so the tab, both timer windows and Overview follow it. It decides the next landing; a row already drawn runs out. Tests: `tests/buffTrustUnknownSource.test.mts`, `potion_buffs.rs`, e2e `buffUnknownSourceSteps.mts` |
