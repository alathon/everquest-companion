//! Shield of Lava's self landing is `You are enveloped by lava.` in the game; the wiki says
//! `in lava` (fork PR #23). The corrected sentence parses as the spell's own landing. The window is
//! `tests/fixtures/shield-lava-cast.log`, from the contributor's log, scrubbed.
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use serde_json::Value;

const CAST: &str = include_str!("../../../../tests/fixtures/shield-lava-cast.log");

#[test]
fn shield_of_lava_by_lava_landing_is_a_self_buff() {
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some("Primitive".to_string()),
    );
    let landing = CAST
        .lines()
        .find(|l| l.ends_with("You are enveloped by lava."))
        .expect("the fixture holds the landing");
    let mut ev = Ev::new();
    assert!(parser.parse_event(landing, 0, &mut ev), "{landing}");
    let parsed: Value = serde_json::from_str(ev.finish()).unwrap();
    assert_eq!(parsed["kind"], "buffApply", "{parsed}");
    assert_eq!(parsed["target"], "self", "{parsed}");
    assert_eq!(parsed["spell"], "Shield of Lava", "{parsed}");
}
