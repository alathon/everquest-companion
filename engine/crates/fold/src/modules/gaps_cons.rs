//! Each mob's con levels per zone (owner, 2026-11-28: "if I con something we should store details
//! about its level range"), for a page's empty `|level` (`src/shared/gapLevelUpdates.ts`).
//!
//! The Gaps rows kept a con tally only for a name the wiki lacks (`gaps_details.rs` `cons`), and the
//! consider ring keeps the last CONSIDER_CAP mobs. This keeps every mob the player cons, compact: per
//! (mob, zone as the zone line printed it) the least and most level, how many cons, and whether a con
//! called it a rare creature. One name can be two mobs (`a kobold` in two zones), so the zone stays
//! apart, as the coin's and the factions' do (`gaps_coin.rs`).
//!
//! BOUNDED: at CONS_CAP pairs the one conned longest ago gives way. The owner's ten log files held
//! 2,771 pairs over 13,669 cons (2026-11-28).

use serde_json::{json, Value};
use std::collections::HashMap;

/// Pairs kept; the owner's whole history is 2,771.
pub const CONS_CAP: usize = 4_096;

#[derive(serde::Serialize, serde::Deserialize)]
struct Range {
    mob: String,
    zone: String,
    min: i64,
    max: i64,
    n: u32,
    rare: bool,
    /// When last conned, in cons: the oldest gives way at the cap.
    last: u64,
}

#[derive(Default, serde::Serialize, serde::Deserialize)]
pub struct MobCons {
    #[serde(with = "crate::persist::pairs")]
    ranges: HashMap<(String, String), Range>,
    tick: u64,
}

impl MobCons {
    pub fn clear(&mut self) {
        *self = Self::default();
    }

    /// A con of `mob` at `level` in `zone`. True when the served list changed (every counted con does).
    pub fn con(&mut self, mob: &str, level: Option<i64>, rare: bool, zone: Option<&str>) -> bool {
        let Some(level) = level.filter(|l| *l > 0) else {
            return false;
        };
        let zone = zone.unwrap_or_default();
        self.tick += 1;
        let key = (mob.to_lowercase(), zone.to_lowercase());
        if !self.ranges.contains_key(&key) && self.ranges.len() >= CONS_CAP {
            self.evict_oldest();
        }
        let tick = self.tick;
        let r = self.ranges.entry(key).or_insert_with(|| Range {
            mob: mob.to_string(),
            zone: zone.to_string(),
            min: level,
            max: level,
            n: 0,
            rare: false,
            last: tick,
        });
        r.min = r.min.min(level);
        r.max = r.max.max(level);
        r.n += 1;
        r.rare |= rare;
        r.last = tick;
        true
    }

    fn evict_oldest(&mut self) {
        let oldest = self
            .ranges
            .iter()
            .min_by_key(|(_, r)| r.last)
            .map(|(k, _)| k.clone());
        if let Some(k) = oldest {
            self.ranges.remove(&k);
        }
    }

    /// `[{mob, zone, min, max, n, rare?}]`, by mob then zone; `rare` only when a con said so.
    pub fn serve(&self) -> Value {
        let mut ranges: Vec<&Range> = self.ranges.values().collect();
        ranges.sort_by(|a, b| a.mob.cmp(&b.mob).then_with(|| a.zone.cmp(&b.zone)));
        Value::Array(
            ranges
                .iter()
                .map(|r| {
                    let mut row = json!({ "mob": r.mob, "zone": r.zone, "min": r.min, "max": r.max, "n": r.n });
                    if r.rare {
                        row["rare"] = json!(true);
                    }
                    row
                })
                .collect(),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::{MobCons, CONS_CAP};

    /// One name in two zones is two ranges; a level of 0 (an unread line) is no con.
    #[test]
    fn each_zone_keeps_its_own_range_and_a_rare_con_marks_it() {
        let mut c = MobCons::default();
        assert!(c.con("a kobold", Some(3), false, Some("The Rathe Mountains")));
        assert!(c.con("A kobold", Some(5), false, Some("The Rathe Mountains")));
        assert!(c.con("a kobold", Some(12), false, Some("The Warrens")));
        assert!(c.con("Commander ilis", Some(55), true, Some("Old Sebilis")));
        assert!(!c.con("a kobold", Some(0), false, Some("The Warrens")));
        assert!(!c.con("a kobold", None, false, None));
        assert_eq!(
            c.serve(),
            serde_json::json!([
                { "mob": "Commander ilis", "zone": "Old Sebilis", "min": 55, "max": 55, "n": 1, "rare": true },
                { "mob": "a kobold", "zone": "The Rathe Mountains", "min": 3, "max": 5, "n": 2 },
                { "mob": "a kobold", "zone": "The Warrens", "min": 12, "max": 12, "n": 1 }
            ])
        );
    }

    /// At the cap the pair conned longest ago gives way, not the newest.
    #[test]
    fn at_the_cap_the_oldest_pair_gives_way() {
        let mut c = MobCons::default();
        for i in 0..CONS_CAP {
            c.con(&format!("mob {i}"), Some(10), false, None);
        }
        c.con("mob 0", Some(11), false, None);
        c.con("a newcomer", Some(20), false, None);
        let served = c.serve();
        let names: Vec<&str> = served
            .as_array()
            .unwrap()
            .iter()
            .map(|r| r["mob"].as_str().unwrap())
            .collect();
        assert_eq!(names.len(), CONS_CAP);
        assert!(names.contains(&"mob 0"), "re-conned, so not the oldest");
        assert!(!names.contains(&"mob 1"), "the oldest left");
        assert!(names.contains(&"a newcomer"));
    }
}
