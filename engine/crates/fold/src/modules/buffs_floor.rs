//! The FLOOR the duration learner stands on, and the level it is read at.
//!
//! The floor is the catalog's base duration, read at your level when the wiki states it as a level
//! formula and the caster is you or unknown, then grown by the upgrade tier the log named for this
//! (line, caster) — see `buffs_stats.rs`'s header for what the estimator does with it.
//!
//! A sibling `impl` because `buffs_stats.rs` sits at the factoring bar.

use crate::modules::buffs_shapes::{scaled_floor_ms, SELF_CASTER, UNKNOWN_CASTER};
use crate::modules::buffs_stats::SpellStats;
use crate::spell_facts::SpellRow;

impl SpellStats {
    /// The log stated your level (`None`: a rebirth wiped it). Returns whether it changed, which is
    /// when live rows must be restated, because a level-formula floor moves with it.
    pub fn set_level(&mut self, level: Option<i64>) -> bool {
        self.touched();
        let changed = self.level != level;
        self.level = level;
        changed
    }

    /// The FLOOR the estimator stands on. A spell whose upgrade path nobody witnessed, cast by
    /// somebody whose level does not move it, is its catalog duration exactly.
    pub fn floor_for(&self, key: &str, caster: &str) -> Option<i64> {
        let row = self.row_of(key)?;
        let base = self.level_base_ms(row, caster).or(row.duration_ms)?;
        let tier = self.cast_tier(key, caster);
        Some(scaled_floor_ms(base, row.category, tier))
    }

    /// The level-formula base at your level, for the casters your level speaks for: your own casts,
    /// and `Unknown source` landings (a potion reads your level; for a click or a group buff the
    /// caster's level is unknown and yours is the nearest guess). A named other caster's level is
    /// not known. `None` sends the floor back to the catalog's number, the formula's top.
    fn level_base_ms(&self, row: &SpellRow, caster: &str) -> Option<i64> {
        if caster != SELF_CASTER && caster != UNKNOWN_CASTER {
            return None;
        }
        Some(row.level_duration?.at(self.level?))
    }
}
