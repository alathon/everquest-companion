//! The FLOOR the duration learner stands on, and the level it is read at.
//!
//! The floor is the catalog's base duration, read at the caster's level where that level is known,
//! then grown by the upgrade tier the log named for this (line, caster) — see `buffs_stats.rs`'s
//! header for what the estimator does with it.
//!
//! WHOSE LEVEL (owner, 2026-12-05: the duration scales with the CASTER's level). Your own cast,
//! which includes a potion or a click with a cast time (it prints `You begin casting`), is read at
//! your level: the HIGHEST any ding or own `/who` row has stated since the last rebirth (owner, the
//! same day). The log's level is the loadout's lowest class, and a spell of a higher class in it is
//! cast at that class's level: the owner's Alacrity at a stated 23 ran 692-829 s, the 110-tick cap
//! (caster 50 or more) with his focus, where 23 reads 336 s. No line lowers it (no level-down line
//! appears in the owner's log or the parser); only a rebirth clears it.
//!
//! Nobody else's level is in the log: a named caster, and an `Unknown source` landing (an instant
//! click prints no cast line, so the log cannot tell it from a group member's buff), keep the top.
//! So does your own cast while the log has stated no level.
//!
//! WHAT IS READ AT THAT LEVEL, first answer wins: the game's own formula and cap from the player's
//! `spells_us.txt` (`crate::client_duration`, pushed in `buffTrust.define`); else the wiki's level
//! range (`crate::level_duration`); else the catalog's number.
//!
//! A sibling `impl` because `buffs_stats.rs` sits at the factoring bar.

use crate::client_duration::ClientDuration;
use crate::modules::buffs_shapes::{scaled_floor_ms, SELF_CASTER};
use crate::modules::buffs_stats::SpellStats;
use crate::spell_facts::SpellRow;
use std::collections::HashMap;

impl SpellStats {
    /// The log stated your level: kept when it is the highest since the last rebirth (this file's
    /// header). Returns whether the kept level moved, which is when live rows must be restated.
    pub fn note_level(&mut self, level: i64) -> bool {
        self.touched();
        if self.level.is_some_and(|held| held >= level) {
            return false;
        }
        self.level = Some(level);
        true
    }

    /// A rebirth: the character the levels belonged to is gone.
    pub fn clear_level(&mut self) {
        self.touched();
        self.level = None;
    }

    /// The client's duration statements, replaced whole (`buffTrust.define`). Returns whether they
    /// changed, which is when live rows must be restated.
    pub fn set_client_durations(&mut self, next: HashMap<String, ClientDuration>) -> bool {
        self.touched();
        let changed = self.client != next;
        self.client = next;
        changed
    }

    /// The FLOOR the estimator stands on. A spell whose upgrade path nobody witnessed, cast by
    /// somebody whose level is not known, is its catalog duration exactly.
    pub fn floor_for(&self, key: &str, caster: &str) -> Option<i64> {
        let row = self.row_of(key)?;
        let base = self.level_base_ms(key, row, caster).or(row.duration_ms)?;
        let tier = self.cast_tier(key, caster);
        Some(scaled_floor_ms(base, row.category, tier))
    }

    /// The base at the caster's level, which is known only for your own casts (this file's
    /// header). `None` sends the floor back to the catalog's number.
    fn level_base_ms(&self, key: &str, row: &SpellRow, caster: &str) -> Option<i64> {
        if caster != SELF_CASTER {
            return None;
        }
        let level = self.level?;
        let client = self.client.get(key).and_then(|c| c.at(level));
        client.or_else(|| row.level_duration.map(|d| d.at(level)))
    }
}
