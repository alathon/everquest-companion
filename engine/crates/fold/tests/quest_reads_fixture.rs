//! `questReads` over real lines (owner, 2026-12-05: "sure tick it", on the app ticking a required
//! "right-click to read" step from the log). `tests/fixtures/quest-reads.log` is the owner's log, third-
//! party chat dropped by `shared/logScrub.ts` and the character renamed `Primitive`: the Burning Soul of
//! the Pious read four times (2026-12-03 23:15:48, 2026-12-05 14:46:11, 15:16:29, 15:20:38) and the
//! Virtuous once (14:46:13), each a plain line with no prefix; the Pious handed to Lord Grimrot two
//! seconds after its last read; the Pestilent looted and never read; and two long lines of other text
//! (the map's Find mode notice, an AA description) that must read as nothing.

use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::quest_reads::QuestReadsModule;
use fold::EqModule;
use serde_json::Value;
use std::path::PathBuf;

fn fold_fixture(name: &str) -> (Value, Vec<String>) {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../../tests/fixtures")
        .join(name);
    let text = std::fs::read_to_string(&path).expect("the fixture log");
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        None,
        Some("Primitive".to_string()),
    );
    let mut m = QuestReadsModule::new();
    let mut kinds = Vec::new();
    for (seq, raw) in text.lines().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            let ev = Event::from_json(ev.finish()).expect("a JSON object");
            if raw.contains("fading embers") {
                kinds.push(ev.kind_of().as_str().to_string());
            }
            m.on_event(&ev, false);
        }
    }
    (m.snapshot()["state"].clone(), kinds)
}

#[test]
fn every_read_of_a_known_item_is_filed_and_nothing_else() {
    let (state, kinds) = fold_fixture("quest-reads.log");
    assert_eq!(
        kinds, ["unknown"; 5],
        "the game prints an item's text as a line no parser family claims"
    );
    let rows = state.as_array().expect("rows");
    let items: Vec<&str> = rows
        .iter()
        .map(|r| r["item"].as_str().expect("item"))
        .collect();
    assert_eq!(
        items,
        [
            "Burning Soul of the Pious",
            "Burning Soul of the Pious",
            "Burning Soul of the Virtuous",
            "Burning Soul of the Pious",
            "Burning Soul of the Pious",
        ]
    );
    let ts: Vec<i64> = rows.iter().map(|r| r["ts"].as_i64().expect("ts")).collect();
    assert!(ts.windows(2).all(|w| w[0] < w[1]), "oldest read first");
    assert_eq!(
        ts[4] - ts[3],
        (4 * 60 + 9) * 1000,
        "15:16:29 to 15:20:38, the read just before the hand-in"
    );
}
