//! How many summoned pets one owner holds at once, read off each line's own date (Kunark readiness
//! plan item 17; requirements/pet-rules.md, 2026-12-02).
//!
//! Before Rulers of Kunark a player has one summoned pet, and a new summon despawns the old one
//! without a line: the successor's claim is the only evidence (world-model law 4). From launch day
//! certain loadouts hold several at once, so a claim retires nothing until the owner would hold one
//! too many. The switch is the line's stamp, the way `gaps_players::player_level_cap` reads the
//! level cap, so an old log keeps reading the old way and no wall clock is consulted.
//!
//! Built before any multi-pet line was seen (owner, relayed 2026-12-02: "make your best guess.
//! We'll fix it on go-live day."). The plan's item 17 lists what to check against the first log.

use crate::modules::gaps_players::KUNARK_LAUNCH_DAY;
use std::sync::OnceLock;

/// Summoned pets per owner before Rulers of Kunark.
pub const SUMMONED_PET_CAP: usize = 1;

/// Summoned pets per owner from Rulers of Kunark (2026-12-08). Source, the Artes page
/// (everquestlegends.com news, 2026-11-24, in docs/community/plans/2026-11-28-kunark/sources.md):
/// "Summoner Arte: 3 pet classes (Nec, Mag, Enc, Bst) -> one pet each; only one charm at a time"
/// and "Bifurcation Invocation: 2+ pet classes -> two summoned pets"; "Only one Arte active", and an
/// active Arte "suppresses your stance or invocation", so the stated most is three. The client's
/// limit line (`You cannot have more pets: you have %1, and the Summoner Arte allows %2.`) carries
/// the number as a blank. Unseen in a log until launch day.
pub const KUNARK_SUMMONED_PET_CAP: usize = 3;

/// The cap the line's date puts in force.
pub fn summoned_cap(several: bool) -> usize {
    if several {
        KUNARK_SUMMONED_PET_CAP
    } else {
        SUMMONED_PET_CAP
    }
}

/// True when `raw` (`[Tue Dec 08 00:00:01 2026] ...`) was written on or after `KUNARK_LAUNCH_DAY`,
/// local, as the log's own wall clock prints it. A line with no readable stamp (a test's JSON event)
/// keeps today's one-pet rule: the doubtful case leaves a pet's later swings on an "owner unknown"
/// row rather than crediting a name nobody vouched for.
pub fn several_pets(raw: &str) -> bool {
    stamp_day(raw).is_some_and(|day| day >= launch_day())
}

/// `KUNARK_LAUNCH_DAY` as (year, month, day), read once.
fn launch_day() -> (u32, u32, u32) {
    static DAY: OnceLock<(u32, u32, u32)> = OnceLock::new();
    *DAY.get_or_init(|| {
        let mut parts = KUNARK_LAUNCH_DAY.split('-').map(|p| p.parse().unwrap_or(0));
        let mut next = || parts.next().unwrap_or(0);
        (next(), next(), next())
    })
}

/// The stamp's date as (year, month, day), without allocating: asked once per line.
fn stamp_day(raw: &str) -> Option<(u32, u32, u32)> {
    const MONTHS: [&str; 12] = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    let stamp = raw.strip_prefix('[')?.split(']').next()?;
    let mut parts = stamp.split_whitespace();
    let (_, month, day, _, year) = (
        parts.next()?,
        parts.next()?,
        parts.next()?,
        parts.next()?,
        parts.next()?,
    );
    let m = MONTHS.iter().position(|x| *x == month)? as u32 + 1;
    Some((year.parse().ok()?, m, day.parse().ok()?))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_eve_of_launch_keeps_one_pet_and_launch_day_allows_three() {
        assert!(!several_pets(
            "[Mon Dec 07 23:59:59 2026] Gonekn says, 'Hi.'"
        ));
        assert!(several_pets(
            "[Tue Dec 08 00:00:00 2026] Gonekn says, 'Hi.'"
        ));
        assert!(several_pets(
            "[Fri Jan 01 09:00:00 2027] Gonekn says, 'Hi.'"
        ));
        assert!(!several_pets(
            "[Sat Oct 10 18:13:30 2026] Gonekn says, 'Hi.'"
        ));
        assert_eq!(summoned_cap(false), 1);
        assert_eq!(summoned_cap(true), 3);
    }

    #[test]
    fn a_line_with_no_readable_stamp_keeps_one_pet() {
        assert!(!several_pets(""));
        assert!(!several_pets("x"));
        assert!(!several_pets("[not a stamp] Gonekn says, 'Hi.'"));
    }
}
