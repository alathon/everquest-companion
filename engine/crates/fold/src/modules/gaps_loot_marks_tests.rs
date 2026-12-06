//! The Event log's loot and destroy marks against the Gaps tab's Items rows: one decision, so the
//! overlay never asks for a screenshot of an item the tab does not list, and the tab lists every item
//! the overlay calls missing (owner, 2026-12-05: "event log tells me spell is missing but it doesn't
//! show anywhere in the wiki gaps"). The lines are the owner's of that evening
//! (eqlog_Drywrought_oggok.txt, East Freeport): Xelha Nevagon's reward for Fire Beetle Eyes put the scroll in
//! the bags with no line, and the destroy was the first line naming it.

use super::MarkSlot;
use crate::event::Event;
use crate::knowledge::{Answer, GapIndex, Knowledge, Miss, OwnLoot};
use crate::modules::consider::mob_key;
use crate::modules::event_feed::EventFeedModule;
use crate::modules::gaps::GapsModule;
use crate::EqModule;
use serde_json::{json, Value};
use std::sync::Arc;

/// Knows one item, Bone Chips, a quest item (so the feed admits it); the spell catalog is the real
/// one. Its lookup answers as production's does: items.json has no `Spell: Reclaim Energy` record,
/// so the lookup's `found` is false for the scroll, which is what the overlay used to read.
struct Corpus;

impl Knowledge for Corpus {
    fn item(&self, name: &str) -> Answer {
        let known = name == "Bone Chips";
        Answer {
            record: json!({ "name": name, "lore": false, "quest": known, "questUses": [] }),
            found: known,
        }
    }
    fn identity_keys(&self, mob: &str) -> Vec<String> {
        vec![mob_key(mob)]
    }
    fn mob(&self, name: &str, _loot: &dyn OwnLoot) -> Answer {
        Answer {
            record: json!({ "name": name }),
            found: false,
        }
    }
    fn known_mob(&self, _name: &str) -> bool {
        false
    }
    fn take_misses(&self) -> Vec<Miss> {
        Vec::new()
    }
    fn gap_index(&self) -> GapIndex {
        GapIndex {
            item_pages: vec![("bone chips".into(), "Bone Chips".into())],
            ..GapIndex::default()
        }
    }
}

/// The two modules as `crate::registered` builds them: one slot, the Gaps module first.
struct Pair {
    gaps: GapsModule,
    feed: EventFeedModule,
    seq: i64,
}

impl Pair {
    fn new() -> Self {
        let slot = MarkSlot::default();
        let k: Arc<dyn Knowledge> = Arc::new(Corpus);
        let mut gaps = GapsModule::sharing(slot.clone());
        gaps.install_knowledge(&k);
        let mut feed = EventFeedModule::sharing(slot);
        feed.install_knowledge(&k);
        let mut p = Pair { gaps, feed, seq: 0 };
        p.send(json!({ "kind": "zone", "zone": "East Freeport" }));
        p
    }

    fn send(&mut self, mut ev: Value) {
        self.seq += 1;
        ev["seq"] = json!(self.seq);
        ev["ts"] = json!(1_796_517_427_000_i64 + self.seq * 1000);
        ev["raw"] = json!(format!("[Sat Dec 05 16:37:07 2026] line {}", self.seq));
        let ev = Event::from_value(ev);
        self.gaps.on_event(&ev, true);
        self.feed.on_event(&ev, true);
    }

    /// `You successfully destroyed N X.`, as the parser emits it.
    fn destroy(&mut self, item: &str, count: i64) {
        self.send(
            json!({ "kind": "loot", "item": item, "disposition": "destroyed", "count": count }),
        );
    }

    fn loot(&mut self, item: &str) {
        self.send(json!({ "kind": "loot", "item": item, "source": "a ghoul assassin" }));
    }

    /// The feed's rows as `title · detail · mark`, oldest first.
    fn feed_rows(&self) -> Vec<String> {
        let ring = self.feed.snapshot()["state"].clone();
        let mark = |r: &Value| {
            if r["unknown"] == true {
                "missing"
            } else {
                "none"
            }
        };
        ring.as_array()
            .expect("ring")
            .iter()
            .map(|r| {
                format!(
                    "{} · {} · {}",
                    r["title"].as_str().unwrap_or(""),
                    r["detail"].as_str().unwrap_or(""),
                    mark(r)
                )
            })
            .collect()
    }

    /// The Gaps tab's Items rows: `name [kinds]`.
    fn item_rows(&self) -> Vec<String> {
        let rows = self.gaps.snapshot()["state"]["rows"].clone();
        let kinds = |r: &Value| {
            r["kinds"]
                .as_array()
                .expect("kinds")
                .iter()
                .filter_map(Value::as_str)
                .collect::<Vec<_>>()
                .join(",")
        };
        rows.as_array()
            .expect("rows")
            .iter()
            .filter(|r| r["domain"] == "item")
            .map(|r| format!("{} [{}]", r["name"].as_str().unwrap_or(""), kinds(r)))
            .collect()
    }
}

/// The owner's two destroys: Bone Chips (16:36:25) and the scroll (16:37:07). The scroll is known by its
/// spell (gaps_keys.rs: `Reclaim Energy` is in spells.json; the wiki has no `Spell: Reclaim Energy` item
/// page, its spell page stands for it), so the tab lists nothing and the overlay marks nothing.
#[test]
fn a_destroyed_scroll_whose_spell_the_catalog_knows_is_no_gap_on_either_surface() {
    let mut p = Pair::new();
    p.destroy("Bone Chips", 1);
    p.destroy("Spell: Reclaim Energy", 2);
    assert_eq!(p.item_rows(), Vec::<String>::new());
    // Bone Chips is a quest item, so the feed shows its destroy, unmarked; the scroll is neither
    // notable nor a gap, so it is no row at all (it read "missing · screenshot it" before).
    assert_eq!(p.feed_rows(), ["Bone Chips · destroyed · none"]);
}

/// A scroll whose spell the catalog does not know is a real gap, under its whole name, on both.
#[test]
fn a_scroll_of_an_unknown_spell_is_a_gap_on_both() {
    let mut p = Pair::new();
    p.loot("Spell: Zarvok's Unwritten Ward");
    assert_eq!(p.item_rows(), ["Spell: Zarvok's Unwritten Ward [looted]"]);
    assert_eq!(
        p.feed_rows(),
        ["Spell: Zarvok's Unwritten Ward · from a ghoul assassin · missing"]
    );
}

/// An unknown item the log only ever destroyed was in the player's hands: the tab files it
/// `destroyed`, placed nowhere, and the overlay marks it, titled as the row is (tier off).
#[test]
fn an_unknown_item_only_destroyed_is_an_items_row_and_marked() {
    let mut p = Pair::new();
    p.destroy("Glowing Widget +1", 1);
    assert_eq!(p.item_rows(), ["Glowing Widget [destroyed]"]);
    let row = p.gaps.snapshot()["state"]["rows"][0].clone();
    assert!(
        row["details"].get("zones").is_none(),
        "a destroy places nothing"
    );
    assert_eq!(
        row["details"]["dispositions"]["entries"],
        json!([{ "name": "destroyed", "n": 1 }])
    );
    assert_eq!(p.feed_rows(), ["Glowing Widget · destroyed · missing"]);
    // Looted later, the same row, now placed; and the loot is marked too.
    p.loot("Glowing Widget");
    assert_eq!(p.item_rows(), ["Glowing Widget [destroyed,looted]"]);
    assert_eq!(
        p.gaps.snapshot()["state"]["rows"][0]["details"]["zones"]["all"],
        json!(["East Freeport"])
    );
    assert_eq!(
        p.feed_rows()[1],
        "Glowing Widget · from a ghoul assassin · missing"
    );
}

/// Agreement, the owner's question: every item the feed marks missing is an Items row on the tab, and
/// every Items row an item event filed is marked on the feed.
#[test]
fn the_items_the_feed_marks_are_exactly_the_items_rows() {
    let mut p = Pair::new();
    p.destroy("Bone Chips", 1);
    p.destroy("Spell: Reclaim Energy", 2);
    p.loot("Spell: Reclaim Energy");
    p.loot("Song: Zarvok's Lost Verse");
    p.loot("Bone Chips from Reward Chest");
    p.destroy("Glowing Widget", 1);
    p.loot("Black Lizard Talon");
    let marked: Vec<String> = p
        .feed_rows()
        .iter()
        .filter(|r| r.ends_with(" · missing"))
        .map(|r| r.split(" · ").next().unwrap_or("").to_string())
        .collect();
    let mut rows: Vec<String> = p
        .item_rows()
        .iter()
        .map(|r| r.split(" [").next().unwrap_or("").to_string())
        .collect();
    rows.sort();
    let mut marked_sorted = marked.clone();
    marked_sorted.sort();
    assert_eq!(marked_sorted, rows);
    assert_eq!(
        marked,
        [
            "Song: Zarvok's Lost Verse",
            "Glowing Widget",
            "Black Lizard Talon"
        ]
    );
}
