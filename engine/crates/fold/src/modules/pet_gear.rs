//! `/pet inventory check`: what the player's own pet has equipped, read from the chat block the
//! command prints (eqstr 10029 header, 10028 `%1: %2` rows, 10032 the empty reply). The Pets tab
//! draws it (plans/2026-12-04-pets-tab.md). The pet's gear is in no `/outputfile`, so this block
//! is the only source.
//!
//! The block is the header line, then rows stamped the SAME second, each `Slot: Item +N`. It ends
//! at the first line that is not such a row (owner sample, 2026-12-04). The newest check wins; an
//! empty reply is a check too (the pet wears nothing), so it replaces an older list.
//!
//! It also keeps when the game first said `Your pet's will is not sufficient to command its weapon.`
//! (the pet tried a weapon proc above its level; MEASURED.md "Malkil's pets") since the newest check
//! or summon: the Pets tab then says the proc cannot fire for certain (owner, 2026-12-06). Only the
//! first such line after each check or summon is kept, so a fight's dozens of them move nothing.

use crate::event::{Event, Kind};
use crate::message_overlay::message_text_of;
use serde::Serialize;

const HEADER: &str = "Your pet has the following items equipped:";
const EMPTY: &str = "Your pet does not have any items equipped currently.";
const REFUSED: &str = "Your pet's will is not sufficient to command its weapon.";

/// One row of the block: the slot as the game names it, and the item name verbatim (keeps ` +N`).
#[derive(Debug, Clone, PartialEq, Serialize, serde::Deserialize)]
pub struct PetGearItem {
    pub slot: String,
    pub name: String,
}

/// The newest check: its LOG timestamp and its rows in the order the game printed them.
#[derive(Debug, Clone, PartialEq, Serialize, serde::Deserialize)]
pub struct PetGear {
    pub ts: i64,
    pub items: Vec<PetGearItem>,
}

/// `Slot: Item` with a slot of letters and spaces only, so a chat line (`X tells General:1, ...`)
/// can never pass for a row.
fn row_of(text: &str) -> Option<PetGearItem> {
    let (slot, name) = text.split_once(": ")?;
    let slot_ok = !slot.is_empty()
        && slot.len() <= 24
        && slot.starts_with(|c: char| c.is_ascii_uppercase())
        && slot.chars().all(|c| c.is_ascii_alphabetic() || c == ' ');
    let name = name.trim();
    if !slot_ok || name.is_empty() {
        return None;
    }
    Some(PetGearItem {
        slot: slot.to_string(),
        name: name.to_string(),
    })
}

#[derive(Default, serde::Serialize, serde::Deserialize)]
pub struct PetGearReader {
    /// The newest finished or open check.
    gear: Option<PetGear>,
    /// True while the newest check is still taking rows.
    open: bool,
    /// The LOG time of the first refusal line since the newest check or summon, if any.
    #[serde(default)]
    refused: Option<i64>,
}

impl PetGearReader {
    pub fn gear(&self) -> Option<&PetGear> {
        self.gear.as_ref()
    }

    /// When the game first refused the pet its weapon's proc since the newest check or summon.
    pub fn refused_at(&self) -> Option<i64> {
        self.refused
    }

    /// A new pet was summoned: what the game said of the last one's weapon is not this one's.
    pub fn new_pet(&mut self) {
        self.refused = None;
    }

    pub fn clear(&mut self) {
        self.gear = None;
        self.open = false;
        self.refused = None;
    }

    /// Read one event; answers whether the published value moved.
    pub fn observe(&mut self, ev: &Event) -> bool {
        if ev.kind_of() != Kind::Unknown {
            self.open = false;
            return false;
        }
        let text = message_text_of(ev.raw()).trim_end();
        if text == REFUSED {
            self.open = false;
            let first = self.refused.is_none();
            self.refused = self.refused.or(Some(ev.ts()));
            return first;
        }
        if text == HEADER {
            self.gear = Some(PetGear {
                ts: ev.ts(),
                items: Vec::new(),
            });
            self.open = true;
            self.refused = None;
            return true;
        }
        if text == EMPTY {
            self.gear = Some(PetGear {
                ts: ev.ts(),
                items: Vec::new(),
            });
            self.open = false;
            return true;
        }
        if !self.open {
            return false;
        }
        let same_second = self.gear.as_ref().is_some_and(|g| g.ts == ev.ts());
        match (same_second, row_of(text)) {
            (true, Some(item)) => {
                if let Some(g) = self.gear.as_mut() {
                    g.items.push(item);
                }
                true
            }
            _ => {
                self.open = false;
                false
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{PetGearItem, PetGearReader};
    use crate::event::Event;

    fn line(text: &str, ts: i64) -> Event<'static> {
        let raw = format!("[Fri Dec 04 20:08:38 2026] {text}").replace('"', "\\\"");
        Event::from_json(&format!(
            r#"{{"kind":"unknown","ts":{ts},"seq":1,"raw":"{raw}"}}"#
        ))
        .expect("json")
    }

    fn item(slot: &str, name: &str) -> PetGearItem {
        PetGearItem {
            slot: slot.to_string(),
            name: name.to_string(),
        }
    }

    #[test]
    fn the_owner_sample_reads_five_rows_and_stops_at_the_next_line() {
        let mut r = PetGearReader::default();
        let t = 1_000_000;
        r.observe(&line("Zenektik begins casting Spiritual Brawn.", t - 2_000));
        assert!(r.gear().is_none(), "nothing before a check");
        r.observe(&line("Your pet has the following items equipped:", t));
        r.observe(&line("Shoulders: Sode of Empowerment +6", t));
        r.observe(&line("Back: Brewer's Mesh Cloak +7", t));
        r.observe(&line("Primary: Fangol +10", t));
        r.observe(&line("Chest: Red Dragonscale Armor +6", t));
        r.observe(&line("Waist: Belt of the Four Winds +10", t));
        r.observe(&line(
            "Zenektik has been filled with spiritual brawn.",
            t + 8_000,
        ));
        r.observe(&line("Range: Not A Row", t + 8_000));
        let g = r.gear().expect("a check");
        assert_eq!(g.ts, t);
        assert_eq!(
            g.items,
            vec![
                item("Shoulders", "Sode of Empowerment +6"),
                item("Back", "Brewer's Mesh Cloak +7"),
                item("Primary", "Fangol +10"),
                item("Chest", "Red Dragonscale Armor +6"),
                item("Waist", "Belt of the Four Winds +10"),
            ]
        );
    }

    #[test]
    fn a_row_a_second_late_or_a_chat_line_ends_the_block() {
        let mut r = PetGearReader::default();
        r.observe(&line("Your pet has the following items equipped:", 5_000));
        r.observe(&line("Primary: Fangol +10", 5_000));
        r.observe(&line("Rude tells General:1, 'Back: nope'", 5_000));
        r.observe(&line("Back: Brewer's Mesh Cloak +7", 5_000));
        assert_eq!(r.gear().expect("a check").items.len(), 1, "a tell ends it");

        let mut late = PetGearReader::default();
        late.observe(&line("Your pet has the following items equipped:", 5_000));
        late.observe(&line("Primary: Fangol +10", 6_000));
        assert!(
            late.gear().expect("a check").items.is_empty(),
            "a later second is not the block"
        );
    }

    #[test]
    fn the_empty_reply_and_a_newer_check_replace_the_older_list() {
        let mut r = PetGearReader::default();
        r.observe(&line("Your pet has the following items equipped:", 1_000));
        r.observe(&line("Primary: Fangol +10", 1_000));
        r.observe(&line(
            "Your pet does not have any items equipped currently. ",
            9_000,
        ));
        let g = r.gear().expect("a check");
        assert_eq!(
            (g.ts, g.items.len()),
            (9_000, 0),
            "the empty reply is a check of no items"
        );
        r.observe(&line("Your pet has the following items equipped:", 12_000));
        r.observe(&line("Waist: Belt of the Four Winds +10", 12_000));
        let g = r.gear().expect("a check");
        assert_eq!(
            (g.ts, g.items.clone()),
            (12_000, vec![item("Waist", "Belt of the Four Winds +10")])
        );
        r.clear();
        assert!(r.gear().is_none());
    }

    #[test]
    fn the_first_refusal_since_a_check_or_summon_is_kept() {
        let mut r = PetGearReader::default();
        let refused = "Your pet's will is not sufficient to command its weapon.";
        assert!(
            r.observe(&line(refused, 1_000)),
            "the first one moves the value"
        );
        assert!(
            !r.observe(&line(refused, 4_000)),
            "the fight's later ones do not"
        );
        assert_eq!(r.refused_at(), Some(1_000));
        r.observe(&line("Your pet has the following items equipped:", 9_000));
        assert_eq!(r.refused_at(), None, "a new check starts over");
        r.observe(&line("Primary: Fangol +10", 9_000));
        r.observe(&line(refused, 9_000));
        assert_eq!(
            r.gear().expect("a check").items.len(),
            1,
            "the line ends the block"
        );
        assert_eq!(r.refused_at(), Some(9_000));
        r.new_pet();
        assert_eq!(r.refused_at(), None, "a new summon starts over");
    }
}
