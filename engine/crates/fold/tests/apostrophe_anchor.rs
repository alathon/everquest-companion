//! A cast line and the DB may spell one apostrophe with different marks. The anchor join folds
//! them; the instance key does not.

use fold::event::Event;
use fold::{registered, ClusterDeps, Fold};
use serde_json::{json, Value};

/// The song's landing on you, as the parser writes it, with the DB's straight apostrophe.
const LANDING: &str = r#"{"kind":"buffApply","seq":1,"ts":4000,"raw":"a","target":"self","spell":"Jaxan's Jig o' Vigor","illusion":false,"durationMs":18000,"candidates":[{"name":"Jaxan's Jig o' Vigor","durationMs":18000,"illusion":false}]}"#;

fn active_after(lines: &[&str]) -> Value {
    active_under(None, lines)
}

/// The buffs module's active rows after `lines`, under one `buffTrust` payload (or none).
fn active_under(trust: Option<Value>, lines: &[&str]) -> Value {
    let mut fold = Fold::new(
        registered(ClusterDeps {
            facts: fold::spell_facts::SpellFacts::project(&eqlog::spelldb::shared()),
            ..ClusterDeps::default()
        }),
        1000,
    );
    if let Some(payload) = trust {
        assert!(fold.registry.define("buffTrust", &payload));
    }
    for line in lines {
        fold.on_primary(&Event::from_json(line).expect("a JSON object"), false);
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
fn a_backtick_cast_line_anchors_the_straight_apostrophe_db_candidate() {
    let active = active_after(&[
        r#"{"kind":"castBegin","seq":0,"ts":1000,"raw":"c","spell":"Jaxan's Jig o` Vigor"}"#,
        LANDING,
    ]);
    assert_eq!(active.as_array().map(Vec::len), Some(1), "{active}");
    assert_eq!(active[0]["spell"], "Jaxan's Jig o' Vigor", "{active}");
    assert_eq!(active[0]["self"], true, "{active}");
    assert_eq!(active[0]["startedTs"], 4000, "{active}");
    assert!(active[0].get("caster").is_none(), "yours: {active}");
}

/// Without the cast line the landing is not yours. On by default it draws with an unknown source
/// (fork PR #23); with the player's `unknownSource` switch off it opens nothing, as before.
#[test]
fn without_a_cast_line_the_unique_self_buff_has_an_unknown_source() {
    let active = active_after(&[LANDING]);
    assert_eq!(active.as_array().map(Vec::len), Some(1), "{active}");
    assert_eq!(active[0]["caster"], "Unknown source");
    assert!(active[0].get("castName").is_none());
}

#[test]
fn switched_off_the_same_landing_still_opens_nothing() {
    let off =
        json!({ "externals": [], "procDebuffs": false, "procSpells": [], "unknownSource": false });
    let active = active_under(Some(off), &[LANDING]);
    assert_eq!(active.as_array().map(Vec::len), Some(0), "{active}");
}
