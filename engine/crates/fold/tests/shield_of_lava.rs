//! Your own Shield of Lava cast shows on the buff list (fork PR #23). The cast line anchors the
//! landing, and the landing is the corrected `You are enveloped by lava.`: before the correction
//! that sentence named no spell and the buff never opened. Window:
//! `tests/fixtures/shield-lava-cast.log`.

use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::{registered, ClusterDeps, Fold};
use serde_json::Value;

const CAST: &str = include_str!("../../../../tests/fixtures/shield-lava-cast.log");

fn active_after(log: &str) -> Value {
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some("Primitive".to_string()),
    );
    let mut fold = Fold::new(registered(ClusterDeps::default()), 1000);
    for (seq, raw) in log.lines().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            fold.on_primary(
                &Event::from_json(ev.finish()).expect("a JSON object"),
                false,
            );
        }
    }
    let snaps = fold.registry.snapshots();
    snaps["modules"]
        .as_array()
        .expect("modules")
        .iter()
        .find(|m| m["id"] == "buffs")
        .expect("the buffs module")["snapshot"]["state"]["active"]
        .clone()
}

#[test]
fn your_own_shield_of_lava_cast_opens_its_buff() {
    let active = active_after(CAST);
    let row = active
        .as_array()
        .expect("active rows")
        .iter()
        .find(|r| r["spell"] == "Shield of Lava")
        .unwrap_or_else(|| panic!("no Shield of Lava row: {active}"));
    assert_eq!(row["self"], true, "{row}");
    assert_eq!(row["castName"], "Shield of Lava V", "{row}");
}
