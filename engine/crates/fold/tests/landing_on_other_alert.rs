//! An alert on `buffApply` fires for a spell landing on somebody else (issue #30, Pox of
//! Bertoxxulous). The wiki writes the third-person landing `... purulent pock marks.`; the game
//! prints `... purulent pustules.`, so before the correction (`spellCorrectionsList.ts`) the line
//! was no event at all and only the landing on you could fire. The lines are the owner's log of
//! 2026-12-11 with the player's name changed.

use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::alerts::AlertsModule;
use fold::{Defines, EqModule};
use serde_json::json;

/// The raw lines the alert fired on, in order.
fn fired_on(lines: &[&str]) -> Vec<String> {
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some("Thornvale".to_string()),
    );
    let mut alerts = AlertsModule::new();
    alerts.define(&json!([{
        "id": "pox",
        "name": "Pox landed",
        "enabled": true,
        "cooldownMs": 0,
        "sound": { "packId": "p", "soundId": "s" },
        "trigger": {
            "type": "event",
            "kind": "buffApply",
            "where": { "spell": "Pox of Bertoxxulous" }
        }
    }]));
    for (seq, raw) in lines.iter().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            alerts.on_event(&Event::from_json(ev.finish()).unwrap(), true);
        }
    }
    (alerts.take_fires().into_iter())
        .map(|f| f.message)
        .collect()
}

#[test]
fn pox_of_bertoxxulous_fires_on_a_target_as_it_does_on_you() {
    let fired = fired_on(&[
        "[Fri Dec 11 21:05:45 2026] Spectral caller begins casting Pox of Bertoxxulous.",
        "[Fri Dec 11 21:05:47 2026] Orrinth's skin erupts in purulent pustules.",
        "[Fri Dec 11 22:10:40 2026] Your skin erupts in purulent pustules.",
    ]);
    assert_eq!(fired.len(), 2, "{fired:?}");
    assert!(fired[0].contains("Orrinth's skin erupts"), "{fired:?}");
    assert!(fired[1].contains("Your skin erupts"), "{fired:?}");
}
