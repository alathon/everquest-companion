//! The bind point over real lines (owner, 2026-12-04, M3: "does it not have that info anywhere?").
//! `tests/fixtures/bind-point.log` is the owner's two binds of late November, verbatim, chat dropped:
//! North Kaladim (Nov 21), a failed bind ("Try a city"), Dagnor's Cauldron (Nov 28, the bind the game's
//! Rituals window shows), then zone lines, a death and its return to the zone's safe point, and the
//! "area where Bind Affinity is allowed" notice, none of which moves the bind.

use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::character::CharacterModule;
use fold::EqModule;
use serde_json::Value;
use std::path::PathBuf;

fn fold_fixture(name: &str) -> Value {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../../tests/fixtures")
        .join(name);
    let text = std::fs::read_to_string(&path).expect("the fixture log");
    let clock = Clock::new(Tz::get("America/Los_Angeles").unwrap());
    let parser = Parser::new(clock, None, Some("Primitive".to_string()));
    let mut m = CharacterModule::new(None);
    m.reset();
    for (seq, raw) in text.lines().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            m.on_event(
                &Event::from_json(ev.finish()).expect("a JSON object"),
                false,
            );
        }
    }
    m.snapshot()["state"].clone()
}

#[test]
fn the_last_bind_line_is_dagnors_cauldron_and_a_death_does_not_move_it() {
    let state = fold_fixture("bind-point.log");
    assert_eq!(state["bind"]["zone"], "Dagnor's Cauldron");
    let clock = Clock::new(Tz::get("America/Los_Angeles").unwrap());
    assert_eq!(
        state["bind"]["ts"].as_i64(),
        Some(clock.parse_eq_timestamp("Sat Nov 28 17:05:31 2026")),
        "the bind line's own time"
    );
    assert_eq!(
        state["zone"], "New Sebilis Expedition",
        "where you stand is another matter"
    );
}
