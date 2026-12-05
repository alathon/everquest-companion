//! The `buffTrust` define — what the app knows that the log did not say, for the buffs core.
//!
//! Moved out of `buffs.rs` when the payload grew a second half (the proc gate, upstream issue
//! #69): that file sits over the factoring bar and takes no new lines. The `impl` is what it was
//! there, plus the fields added since (the proc gate, the `unknownSource` switch).
//!
//! It lands on the shared core and therefore on both modules at once, so the buff bar and the
//! crowd-control bar cannot end up with two ideas of whose spell just landed. `buffs` answers for
//! the family because it owns the core's construction; `buffTimers` clones the same handle and
//! needs no define of its own.

use crate::modules::buffs::BuffsModule;
use crate::modules::buffs_overrides::parse_overrides;
use serde_json::Value;

/// The strings of a JSON array, skipping anything that is not one. A missing array is empty.
fn strings_of(payload: &Value, key: &str) -> Vec<String> {
    payload
        .get(key)
        .and_then(Value::as_array)
        .map(|list| {
            list.iter()
                .filter_map(|v| v.as_str().map(str::to_owned))
                .collect()
        })
        .unwrap_or_default()
}

impl crate::Defines for BuffsModule {
    fn family(&self) -> &'static str {
        "buffTrust"
    }

    /// The whole preference, replaced whole: the externals allowlist, the proc gate with the
    /// combat effects of the items the player holds (`procDebuffs`, `procSpells` — display names,
    /// keyed by the anchors), and the `unknownSource` switch. A payload with no `externals` is the
    /// malformed case the trait describes and leaves everything as it was; an absent field reads
    /// as the shipped default (procs off and empty, unknown source on), because the app sends the
    /// full set every time.
    fn define(&mut self, payload: &Value) {
        if payload.get("externals").and_then(Value::as_array).is_none() {
            return;
        }
        let flag =
            |key: &str, default: bool| payload.get(key).and_then(Value::as_bool).unwrap_or(default);
        let mut core = self.core.borrow_mut();
        core.anchors.set_trust(strings_of(payload, "externals"));
        core.anchors.set_proc_trust(
            flag("procDebuffs", false),
            strings_of(payload, "procSpells"),
        );
        // Like the two above, it decides the NEXT landing only: a row already drawn under
        // `Unknown source` runs out as it would have, because a landing was decided when it was read
        // and the timer windows flash a row that vanishes as a buff that dropped.
        core.anchors.set_unknown_source(flag("unknownSource", true));
        // The player's duration choices (fork issue #4). A change moves the Durations table and
        // every live buff bar with no log line behind it, so it is announced here. The table reads
        // the estimator on each snapshot; a live row holds the numbers it was projected with, so
        // the rows are restated here or they keep the old length until the next cast.
        if core.stats.set_overrides(parse_overrides(payload)) {
            self.inst.restat_all(&core.stats, &self.pets);
            drop(core);
            self.announce.changed(self.seq);
        }
    }
}
