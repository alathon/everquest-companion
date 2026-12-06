//! A duration the wiki states as a LEVEL FORMULA, read at a level instead of at its top.
//!
//! The wiki writes a level-scaled duration as two points, `1.2 minutes @L1 to 13 minutes @L60`:
//! the duration at the first level that can cast it and at the level where it stops growing (or
//! the last level the page's era knew). The catalog's one number (`parse_duration_ms`) is the TOP
//! of that range, which no caster below the top level ever gets.
//!
//! Measured (2026-12-05, a player's report and the owner's log): Kilva's Skin of Flame states
//! `1.2 minutes @L1 to 13 minutes @L60`, the game's own table gives it two ticks a level plus ten,
//! and a level-44 drinker got 9:48 while the app drew 13:00. The owner's own self buffs follow the
//! same rule at every level he cast them below their cap: Celerity three ticks a level (156 ticks
//! at 40 to 174 at 45, each with his 20% focus), Feedback the same from 29 to 34. EQ Legends' level
//! cap is 50, so every page that tops out at 60 or 65 overstates the duration for every player.
//!
//! The formulas behind the text are linear in the level (some round a half up), so the reading is
//! the straight line through the two points, served in whole ticks. It never goes BELOW the first
//! stated point, because the page says nothing about a caster under it, and never above the second.

use eqlog::spelldb::parse_duration_ms;

/// The EQ tick, the quantum every buff duration is served in.
const TICK_MS: i64 = 6_000;

/// The two points of a level formula: the duration at `lo_level` and at `hi_level`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LevelDuration {
    lo_level: i64,
    lo_ms: i64,
    hi_level: i64,
    hi_ms: i64,
}

impl LevelDuration {
    /// The duration a caster of `level` gets: the first point at or under its level, the second at
    /// or over its level, the line between them in whole ticks.
    #[must_use]
    pub fn at(&self, level: i64) -> i64 {
        if level <= self.lo_level {
            return self.lo_ms;
        }
        if level >= self.hi_level {
            return self.hi_ms;
        }
        let span = (self.hi_ms - self.lo_ms) as f64;
        let share = (level - self.lo_level) as f64 / (self.hi_level - self.lo_level) as f64;
        let ms = self.lo_ms as f64 + span * share;
        ((ms / TICK_MS as f64).round() as i64 * TICK_MS).clamp(self.lo_ms, self.hi_ms)
    }
}

/// The level formula a duration text states, or `None` for every other shape: a flat number, a
/// single `7 minutes @L60` point (no slope to read), or a range whose two ends are not in order.
#[must_use]
pub fn parse_level_duration(text: Option<&str>) -> Option<LevelDuration> {
    use regex::Regex;
    use std::sync::OnceLock;
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| {
        Regex::new(r"(?i)^\s*(.+?)\s*@\s*l([0-9]+)\s+to\s+(.+?)\s*@\s*l([0-9]+)\s*$").unwrap()
    });
    let m = re.captures(text?)?;
    let lo_ms = parse_duration_ms(Some(&m[1]))?;
    let hi_ms = parse_duration_ms(Some(&m[3]))?;
    let lo_level: i64 = m[2].parse().ok()?;
    let hi_level: i64 = m[4].parse().ok()?;
    (hi_level > lo_level && lo_ms > 0 && hi_ms >= lo_ms).then_some(LevelDuration {
        lo_level,
        lo_ms,
        hi_level,
        hi_ms,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(text: &str) -> LevelDuration {
        parse_level_duration(Some(text)).unwrap_or_else(|| panic!("{text} reads"))
    }

    /// Kilva's Skin of Flame: two ticks a level plus ten, which the two points state exactly.
    #[test]
    fn kilvas_skin_of_flame_reads_two_ticks_a_level() {
        let d = read("1.2 minutes @L1 to 13 minutes @L60");
        assert_eq!(d.at(1), 72_000);
        assert_eq!(d.at(44), 588_000, "98 ticks at 44");
        assert_eq!(d.at(45), 600_000, "100 ticks at 45");
        assert_eq!(d.at(50), 660_000, "110 ticks at the level cap");
        assert_eq!(d.at(60), 780_000);
        assert_eq!(d.at(65), 780_000, "never past the top point");
    }

    /// A range that starts at the spell's first level is never read under it.
    #[test]
    fn a_level_under_the_first_point_reads_the_first_point() {
        let d = read("4.4 minutes @L44 to 6.0 minutes @L60");
        assert_eq!(d.at(20), 264_000);
        assert_eq!(d.at(50), 300_000, "one tick a level from 44");
    }

    /// Ticks, hours and a compound side are the same reader the catalog uses; a compound top is
    /// summed, where the catalog's whole-text reading takes its largest piece.
    #[test]
    fn every_unit_the_catalog_reads_is_read_here() {
        assert_eq!(read("1 ticks @L1 to 2 minutes @L40").at(40), 120_000);
        assert_eq!(
            read("3 minutes @L1 to 1 hour 0 minutes @L20").at(20),
            3_600_000
        );
        assert_eq!(
            read("3 minutes @L1 to 3 hours 15 minutes @L65").at(65),
            11_700_000
        );
        assert_eq!(read("18 seconds @L1 to 36 seconds @L60").at(1), 18_000);
    }

    #[test]
    fn a_flat_or_single_point_text_is_not_a_formula() {
        for text in [
            "15 Min",
            "7 minutes @L60",
            "Instant",
            "Permanent",
            "2:24:00 (3:36:00)",
            "6 minutes @L60 to 3 minutes @L1",
        ] {
            assert!(parse_level_duration(Some(text)).is_none(), "{text}");
        }
        assert!(parse_level_duration(None).is_none());
    }
}
