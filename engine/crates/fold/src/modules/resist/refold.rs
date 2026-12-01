//! Reading a persisted resist row back under today's spell key (2026-11-30, the one spell key).
//!
//! A ledger written before that day keyed `denon's disruptive discord` where the fold now keys
//! `denons disruptive discord`; a seeded row the fold cannot find again is a player's history lost.
//! [`ResistBucket::seed_row`](super::ledger::ResistBucket::seed_row) re-folds every row it seeds and
//! sums two rows that then share a key. The app's `ledger.ts` does the same (`refoldRowKeys`,
//! `mergeRowInto`) to the same file.

use super::ledger::{ResistRow, RowSpec, MAX_DISTINCT_DAMAGE_VALUES};
use eqlog::names::spell_canon_key;

/// Re-fold a persisted row's spell keys under today's [`spell_canon_key`]: the spell, and each key of
/// the `|`-joined active debuffs (sorted and de-duplicated again, as `DebuffWindows::active` joins
/// them). The app's `refoldRowKeys`. The key is idempotent, so a row written by this build is left
/// exactly as it was.
pub fn refold_spell_keys(spec: &mut RowSpec) {
    let key = spell_canon_key(&spec.spell_key);
    if key != spec.spell_key {
        spec.spell_key = key;
    }
    if !spec.debuffs.is_empty() {
        let mut parts: Vec<String> = spec.debuffs.split('|').map(spell_canon_key).collect();
        parts.sort();
        parts.dedup();
        let joined = parts.join("|");
        if joined != spec.debuffs {
            spec.debuffs = joined;
        }
    }
}

/// Add one row's counts into another that pools under the same key — the app's `mergeRowInto`:
/// counts summed, the span widened, and past the histogram cap the same give-up [`add_damage`] makes.
pub fn merge_row_into(held: &mut ResistRow, moved: &ResistRow) {
    held.resist += moved.resist;
    held.land += moved.land;
    held.immune += moved.immune;
    for (value, count) in &moved.dmg {
        *held.dmg.entry(value.clone()).or_insert(0) += count;
    }
    if moved.variable {
        held.variable = true;
    }
    held.first_ts = held.first_ts.min(moved.first_ts);
    held.last_ts = held.last_ts.max(moved.last_ts);
    if !held.variable && held.dmg.len() > MAX_DISTINCT_DAMAGE_VALUES {
        held.variable = true;
        for count in held.dmg.values() {
            held.land += count;
        }
        held.dmg.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::super::ledger::{CasterKind, Family, ResistBucket};
    use super::*;

    /// A ledger written before 2026-11-30 (apostrophes kept in spell keys) is read back under the
    /// one key, and a row it then shares a key with is summed rather than overwritten. The app's
    /// `tests/spellKeyParity.test.mts` K3a, row for row.
    #[test]
    fn a_seeded_row_keyed_the_old_way_lands_on_the_new_key_and_sums_with_its_twin() {
        let make = |spell: &str, debuffs: &str, resist, land, dmg: &[(&str, i64)], first, last| {
            ResistRow {
                spec: RowSpec {
                    mob_key: "a gnoll".into(),
                    zone: None,
                    spell_key: spell.into(),
                    family: Family::Cast,
                    caster_kind: CasterKind::SelfCast,
                    caster_level: Some(30),
                    mob_level: Some(20),
                    mob_level_lo: None,
                    mob_level_hi: None,
                    debuffs: debuffs.into(),
                    rank: 0,
                    overchannel: Some(false),
                    caster_classes: None,
                    week: None,
                },
                resist,
                land,
                immune: 0,
                dmg: dmg.iter().map(|(k, v)| ((*k).to_string(), *v)).collect(),
                variable: false,
                first_ts: first,
                last_ts: last,
            }
        };
        let mut bucket = ResistBucket::new();
        bucket.seed_row(make(
            "denon's disruptive discord",
            "tashan's|o`keil's radiation",
            2,
            1,
            &[("9", 1)],
            50,
            60,
        ));
        bucket.seed_row(make(
            "denons disruptive discord",
            "okeils radiation|tashans",
            1,
            4,
            &[("9", 2), ("11", 1)],
            70,
            90,
        ));
        let rows: Vec<&ResistRow> = bucket.rows().collect();
        assert_eq!(rows.len(), 1);
        let r = rows[0];
        assert_eq!(r.spec.spell_key, "denons disruptive discord");
        assert_eq!(r.spec.debuffs, "okeils radiation|tashans");
        assert_eq!((r.resist, r.land, r.first_ts, r.last_ts), (3, 5, 50, 90));
        assert_eq!(r.dmg.get("9"), Some(&3));
        assert_eq!(r.dmg.get("11"), Some(&1));
    }
}
