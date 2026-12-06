//! Your own pet summons: the newest `You begin casting <a pet summon>.` of each pet spell line, so
//! the Pets tab knows which pet you run and at which rank (2026-12-05, Malkil's log).
//!
//! Why the cast and not your level: the log's level is the LOADOUT's, the lowest class in it
//! (`buffs.rs` reads the highest for the same reason), while the pet comes from the pet class's own
//! spell. Malkil's magician pets cast at Greater Conjuration VII fired Short Sword of the Ykesha's
//! level-37 proc while the log stated 17 to 30, and he summons air pets where a level rule would
//! guess water or earth. The cast line names the spell and its rank (`Greater Conjuration: Air X`),
//! which is all the tab needs.
//!
//! One entry per line (`spell_canon_key`), newest first, `KEPT` at most: enough for three pet
//! classes (Kunark) and the tiers a levelling character walks through. A newer tier of the same
//! family is a different line, so the reader takes the newest entry per family; after a
//! reincarnation the first low-tier summon is newer than every old one.

use crate::combat::spellfacts::is_pet_summon_spell;
use crate::event::{Event, Kind};
use eqlog::names::spell_canon_key;
use serde::Serialize;

/// How many pet spell lines are kept, newest first.
const KEPT: usize = 12;

/// One summon cast: the spell as the cast line printed it (rank tail kept) and its LOG time.
#[derive(Debug, Clone, PartialEq, Serialize, serde::Deserialize)]
pub struct PetSummon {
    pub name: String,
    pub ts: i64,
}

#[derive(Default, serde::Serialize, serde::Deserialize)]
pub struct PetSummons {
    /// Newest first, one per spell line.
    casts: Vec<PetSummon>,
}

impl PetSummons {
    pub fn casts(&self) -> &[PetSummon] {
        &self.casts
    }

    pub fn clear(&mut self) {
        self.casts.clear();
    }

    /// Read one event; answers whether the published list moved. Only your own cast-begin of a
    /// pet summon counts: an interrupted or fizzled summon still names the pet you run.
    pub fn observe(&mut self, ev: &Event) -> bool {
        if ev.kind_of() != Kind::CastBegin {
            return false;
        }
        let Some(spell) = ev.str("spell") else {
            return false;
        };
        if !is_pet_summon_spell(spell) {
            return false;
        }
        let key = spell_canon_key(spell);
        self.casts.retain(|c| spell_canon_key(&c.name) != key);
        self.casts.insert(
            0,
            PetSummon {
                name: spell.trim().to_string(),
                ts: ev.ts(),
            },
        );
        self.casts.truncate(KEPT);
        true
    }
}

#[cfg(test)]
mod tests {
    use super::{PetSummon, PetSummons, KEPT};
    use crate::event::Event;

    fn cast(spell: &str, ts: i64) -> Event<'static> {
        Event::from_json(&format!(
            r#"{{"kind":"castBegin","ts":{ts},"seq":1,"raw":"[Sat Dec 05 19:27:51 2026] You begin casting {spell}.","spell":"{spell}"}}"#
        ))
        .expect("json")
    }

    fn names(s: &PetSummons) -> Vec<&str> {
        s.casts().iter().map(|c| c.name.as_str()).collect()
    }

    #[test]
    fn a_pet_summon_is_kept_newest_first_with_its_rank_and_other_casts_are_not() {
        let mut s = PetSummons::default();
        assert!(!s.observe(&cast("Burnout III", 1_000)), "not a pet summon");
        assert!(s.observe(&cast("Greater Conjuration: Air X", 2_000)));
        assert!(s.observe(&cast("Frenzied Spirit X", 3_000)));
        assert_eq!(
            names(&s),
            vec!["Frenzied Spirit X", "Greater Conjuration: Air X"]
        );
        assert_eq!(
            s.casts()[1],
            PetSummon {
                name: "Greater Conjuration: Air X".to_string(),
                ts: 2_000
            }
        );
    }

    #[test]
    fn a_recast_of_a_line_moves_it_to_the_front_and_a_new_rank_replaces_the_old() {
        let mut s = PetSummons::default();
        s.observe(&cast("Elementaling: Air", 1_000));
        s.observe(&cast("Greater Conjuration: Earth IX", 2_000));
        s.observe(&cast("Elementaling: Air", 3_000));
        assert_eq!(
            names(&s),
            vec!["Elementaling: Air", "Greater Conjuration: Earth IX"]
        );
        s.observe(&cast("Greater Conjuration: Earth X", 4_000));
        assert_eq!(
            names(&s),
            vec!["Greater Conjuration: Earth X", "Elementaling: Air"]
        );
    }

    #[test]
    fn only_the_newest_lines_are_kept() {
        let mut s = PetSummons::default();
        let lines = [
            "Elementalkin: Air",
            "Elementaling: Air",
            "Elemental: Air",
            "Minor Summoning: Air",
            "Lesser Summoning: Air",
            "Summoning: Air",
            "Greater Summoning: Air",
            "Minor Conjuration: Air",
            "Lesser Conjuration: Air",
            "Conjuration: Air",
            "Greater Conjuration: Air",
            "Elementalkin: Water",
            "Elementaling: Water",
        ];
        for (i, l) in lines.iter().enumerate() {
            s.observe(&cast(l, i as i64));
        }
        assert_eq!(s.casts().len(), KEPT);
        assert_eq!(s.casts()[0].name, "Elementaling: Water");
        assert!(
            !names(&s).contains(&"Elementalkin: Air"),
            "the oldest line went"
        );
    }
}
