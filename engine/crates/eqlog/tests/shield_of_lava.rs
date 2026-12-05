//! Nullywully's real log, 2026-11-06 12:45:49–51: Shield of Lava V is cast, then
//! "You are enveloped by lava." lands. The catalog's "in lava" never appears in that log.
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use serde_json::Value;

#[test]
fn shield_of_lava_real_landing_is_a_self_buff() {
    let parser = Parser::new(
        Clock::new(Tz::get("Europe/Copenhagen").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some("Nullywully".to_string()),
    );
    let mut ev = Ev::new();
    assert!(parser.parse_event(
        "[Fri Nov 06 12:45:51 2026] You are enveloped by lava.",
        0,
        &mut ev,
    ));
    let parsed: Value = serde_json::from_str(ev.finish()).unwrap();
    assert_eq!(parsed["kind"], "buffApply", "{parsed}");
    assert_eq!(parsed["target"], "self");
    assert_eq!(parsed["spell"], "Shield of Lava");
}
