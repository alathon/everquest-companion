//! `src/main/modules/observedSpellRanks.ts` — which rank of each spell line this character has
//! actually been observed to hold.
//!
//! Two witnesses, and the asymmetry between them is the design. A MERGE line proves the moment of
//! levelling — the same sentence `itemTiers` reads, whose rank-suffixed half is this module's. A
//! CAST at a rank proves possession: `You begin casting X IV.` and `<mob> resisted your X IV!` are
//! the two families that keep the numeral, and they are the only witness for a rank levelled before
//! the log began. A discipline's `You activate X IV.` counts as a cast (disciplines take motes since
//! 2026-11-10).
//!
//! Union, highest wins. `rank` is the max over both; `mergedRank`/`castRank` keep the halves apart,
//! each appearing only once its own witness has spoken. A lower later observation never lowers
//! anything — ranks do not downgrade.
//!
//! The merge lane needs the catalog, the cast lane does not: a merge names an ITEM, and an item
//! ending in a roman numeral need not be a spell, while a cast names a spell by construction. Some
//! castable abilities (`Lay on Hands`) have no wiki page at all.
//!
//! Unsuffixed names are not evidence — rank 1 is the default state, so folding `You begin casting
//! Clarity.` would mint a row for every spell ever cast.
//!
//! The row key is the spell's own name folded since 2026-12-06 (`spell_upgrade`, the app's
//! `spellUpgrade`): `burnout iii` for `Burnout III X`, never the family key `burnout`, so a spell
//! whose own name ends in a numeral is its own row. The catalog probe is the family key of that
//! spell (`spell_canon_key`), the key the catalog is built with.

use crate::event::{Event, Kind};
use crate::jsmap::JsMap;
use crate::EqModule;
use eqlog::jsstr::js_trim;
use eqlog::names::{rank_tail, spell_canon_key, spell_upgrade, spell_upgrade_merged};

/// The spell and upgrade one observation names, `spell_upgrade`'s answer kept for the row.
struct SpellRank {
    base: String,
    rank: i64,
}
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::HashSet;

#[derive(Debug, Clone, Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ObservedSpellRankRow {
    key: String,
    name: String,
    rank: i64,
    merges: i64,
    first_at: i64,
    last_at: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    merged_rank: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    cast_rank: Option<i64>,
}

/// Which witness an observation came from.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Witness {
    Merge,
    Cast,
}

#[derive(serde::Serialize, serde::Deserialize)]
pub struct ObservedSpellRanksModule {
    rows: JsMap<ObservedSpellRankRow>,
    seq: i64,
    /// `ObservedSpellRanksDeps.knownSpell`. An empty set is the absent-dependency default: no merge
    /// is admitted, withholding a claim rather than inventing spells out of item names.
    #[serde(skip)]
    known_spell: HashSet<String>,
    /// The announce cursor — see [`crate::announce`]. Bumped inside `observe`, past its refusals.
    announce: crate::announce::Announce,
}

impl ObservedSpellRanksModule {
    pub fn new(known_spell: HashSet<String>) -> Self {
        ObservedSpellRanksModule {
            rows: JsMap::new(),
            seq: 0,
            known_spell,
            announce: crate::announce::Announce::default(),
        }
    }

    /// Fold one observation of `raw` (a display name that may carry a roman numeral) at `ts`. An
    /// unsuffixed name is not evidence and returns immediately, which is also the cheap exit for
    /// most casts and for every ` +N` item merge.
    ///
    /// Which spell and which upgrade is `spell_upgrade` (2026-12-06): `Burnout III X` is Burnout III
    /// at X, a cast of `Burnout III` is the spell Burnout III never upgraded (no row), and a merge's
    /// last numeral is always the upgrade (`create a new item: Yaulp II` is Yaulp at II).
    fn observe(&mut self, raw: &str, ts: i64, how: Witness) {
        if !rank_tail().is_match(js_trim(raw)) {
            return;
        }
        let up = match how {
            Witness::Merge => spell_upgrade_merged(raw),
            Witness::Cast => spell_upgrade(raw),
        };
        if up.rank == 0 || up.spell.is_empty() || up.key.is_empty() {
            return;
        }
        let key = up.key;
        // The catalog is keyed by the family key; the spell's own is one of its names.
        if how == Witness::Merge && !self.known_spell.contains(&spell_canon_key(&up.spell)) {
            return;
        }
        let parsed = SpellRank {
            base: up.spell,
            rank: up.rank,
        };
        let prev = self.rows.get(&key).cloned();
        // `base` keeps the raw casing and punctuation the log used; the key is the lowercased fold.
        // The first spelling seen wins and is never rewritten — the log outranks the wiki on names.
        let mut next = match prev.clone() {
            Some(p) => ObservedSpellRankRow { last_at: ts, ..p },
            None => ObservedSpellRankRow {
                key: key.clone(),
                name: parsed.base,
                rank: 0,
                merges: 0,
                first_at: ts,
                last_at: ts,
                merged_rank: None,
                cast_rank: None,
            },
        };
        if how == Witness::Merge {
            next.merges += 1;
            next.merged_rank = Some(
                prev.and_then(|p| p.merged_rank)
                    .unwrap_or(0)
                    .max(parsed.rank),
            );
        } else {
            next.cast_rank = Some(prev.and_then(|p| p.cast_rank).unwrap_or(0).max(parsed.rank));
        }
        next.rank = next.rank.max(parsed.rank);
        self.rows.insert(key, next);
        // `last_at` is this sighting's instant, so a row that reaches here is always rewritten.
        self.announce.changed(self.seq);
    }
}

impl EqModule for ObservedSpellRanksModule {
    crate::persist_state!(keep: [known_spell], shared: []);

    fn id(&self) -> &'static str {
        "observedSpellRanks"
    }

    fn reset(&mut self) {
        self.rows.clear();
        self.seq = 0;
        self.announce.reset();
    }

    fn on_event(&mut self, ev: &Event, _live: bool) {
        self.seq = ev.seq();
        match ev.kind_of() {
            // Character rebirth: every rank before the boundary belongs to the dead beta character.
            Kind::Epoch => {
                self.rows.clear();
                self.announce.changed(self.seq);
            }
            // A ` +N` result is an item level (itemTiers owns it) and carries no numeral, so it
            // falls out of `observe` on the rank test with no second check here.
            Kind::ItemMerge => {
                let item = ev.str("item").unwrap_or_default().to_string();
                self.observe(&item, ev.ts(), Witness::Merge);
            }
            Kind::CastBegin => {
                let spell = ev.str("spell").unwrap_or_default().to_string();
                self.observe(&spell, ev.ts(), Witness::Cast);
            }
            // `You activate <Discipline> <rank>.` — a discipline is used, not cast (`You activate Skull
            // Bash.`, the owner's log), and disciplines upgrade with motes since 2026-11-10. Same rule
            // as a cast: only a numeral is evidence, so the unsuffixed AA activations (`Quick Buff`)
            // fall out of `observe` untouched.
            Kind::AaActivate => {
                let name = ev.str("name").unwrap_or_default().to_string();
                self.observe(&name, ev.ts(), Witness::Cast);
            }
            // `<target> resisted your <Spell> <rank>!` — your cast, named with its numeral. The
            // other two resist shapes are somebody else's spell and say nothing about what you own.
            Kind::Resist if !ev.bool("incoming") && ev.str("caster") == Some("you") => {
                let spell = ev.str("spell").unwrap_or_default().to_string();
                self.observe(&spell, ev.ts(), Witness::Cast);
            }
            _ => {}
        }
    }

    /// Moves on a rank sighting that reached the map. See the `announce` field.
    fn published_seq(&self) -> Option<i64> {
        Some(self.announce.cursor())
    }

    fn snapshot(&self) -> Value {
        json!({ "seq": self.seq, "state": self.rows })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fold(m: &mut ObservedSpellRanksModule, line: &str) {
        m.on_event(&Event::from_json(line).expect("a JSON event"), true);
    }

    fn rank_of(m: &ObservedSpellRanksModule, key: &str) -> Option<(i64, Option<i64>)> {
        let snap = m.snapshot();
        let row = snap["state"].get(key)?;
        Some((row["rank"].as_i64()?, row["castRank"].as_i64()))
    }

    /// Kunark readiness P0 #3 (2026-11-29): a discipline's numeral reads like a spell's.
    #[test]
    fn a_discipline_activation_with_a_numeral_is_a_cast_witness() {
        let mut m = ObservedSpellRanksModule::new(HashSet::new());
        fold(
            &mut m,
            r#"{"kind":"aaActivate","seq":1,"ts":1000,"raw":"a","name":"Skull Bash III"}"#,
        );
        fold(
            &mut m,
            r#"{"kind":"castBegin","seq":2,"ts":2000,"raw":"c","spell":"Rage IX"}"#,
        );
        assert_eq!(rank_of(&m, "skull bash"), Some((3, Some(3))));
        assert_eq!(rank_of(&m, "rage"), Some((9, Some(9))));
        // Unsuffixed activations (every AA, a discipline at rank 1) mint nothing.
        fold(
            &mut m,
            r#"{"kind":"aaActivate","seq":3,"ts":3000,"raw":"a","name":"Quick Buff"}"#,
        );
        fold(
            &mut m,
            r#"{"kind":"aaActivate","seq":4,"ts":4000,"raw":"a","name":"Tendon Slice"}"#,
        );
        assert_eq!(rank_of(&m, "quick buff"), None);
        assert_eq!(rank_of(&m, "tendon slice"), None);
        // A lower later activation never lowers the rank.
        fold(
            &mut m,
            r#"{"kind":"aaActivate","seq":5,"ts":5000,"raw":"a","name":"Skull Bash II"}"#,
        );
        assert_eq!(rank_of(&m, "skull bash"), Some((3, Some(3))));
    }

    fn merged_rank_of(m: &ObservedSpellRanksModule, key: &str) -> Option<i64> {
        m.snapshot()["state"].get(key)?["mergedRank"].as_i64()
    }

    /// 2026-12-06, shapes from the owner's log of 2026-12-05 and Malkil's: a spell whose own name
    /// ends in a numeral is its own row, and its upgrade is the numeral after that.
    #[test]
    fn a_spell_named_with_a_numeral_is_its_own_row_at_its_upgrade() {
        let known: HashSet<String> = ["yaulp", "burnout", "cannibalize"]
            .into_iter()
            .map(str::to_string)
            .collect();
        let mut m = ObservedSpellRanksModule::new(known);
        let cast = |m: &mut ObservedSpellRanksModule, seq: i64, spell: &str| {
            fold(
                m,
                &format!(
                    r#"{{"kind":"castBegin","seq":{seq},"ts":{seq}000,"raw":"c","spell":"{spell}"}}"#
                ),
            );
        };
        let merge = |m: &mut ObservedSpellRanksModule, seq: i64, item: &str| {
            fold(
                m,
                &format!(
                    r#"{{"kind":"itemMerge","seq":{seq},"ts":{seq}000,"raw":"m","item":"{item}"}}"#
                ),
            );
        };
        // Malkil: the spell Burnout III, merged and cast at X; its bare cast is the spell itself.
        cast(&mut m, 1, "Burnout III");
        assert_eq!(
            rank_of(&m, "burnout"),
            None,
            "Burnout III is not Burnout at III"
        );
        assert_eq!(
            rank_of(&m, "burnout iii"),
            None,
            "a spell never upgraded mints nothing"
        );
        merge(&mut m, 2, "Burnout III X");
        cast(&mut m, 3, "Burnout III X");
        assert_eq!(rank_of(&m, "burnout iii"), Some((10, Some(10))));
        assert_eq!(merged_rank_of(&m, "burnout iii"), Some(10));
        // The owner: Yaulp II at upgrade I; Yaulp merged to II reads as Yaulp at II.
        cast(&mut m, 4, "Yaulp II");
        cast(&mut m, 5, "Yaulp II I");
        merge(&mut m, 6, "Yaulp II");
        assert_eq!(rank_of(&m, "yaulp ii"), Some((1, Some(1))));
        assert_eq!(merged_rank_of(&m, "yaulp"), Some(2));
        assert_eq!(
            rank_of(&m, "yaulp"),
            Some((2, None)),
            "the cast Yaulp II proved no Yaulp rank"
        );
        // Cannibalize merged to II, then cast at V: the catalog's Cannibalize II is not claimed.
        merge(&mut m, 7, "Cannibalize II");
        cast(&mut m, 8, "Cannibalize II");
        cast(&mut m, 9, "Cannibalize V");
        assert_eq!(rank_of(&m, "cannibalize"), Some((5, Some(5))));
        assert_eq!(rank_of(&m, "cannibalize ii"), None);
        // The AA Cannibalization's own spell carries a numeral that is no upgrade.
        cast(&mut m, 10, "Cannibalization I");
        assert_eq!(rank_of(&m, "cannibalization"), None);
        assert_eq!(rank_of(&m, "cannibalization i"), None);
    }
}
