use super::{HailsModule, HAILS_CAP};
use crate::event::Event;
use crate::EqModule;
use serde_json::{json, Value};

fn feed(m: &mut HailsModule, seq: i64, ts: i64, kind: &str, raw: &str) {
    let line = json!({ "kind": kind, "seq": seq, "ts": ts, "raw": raw });
    m.on_event(&Event::from_json(&line.to_string()).expect("object"), false);
}

fn hail(m: &mut HailsModule, seq: i64, ts: i64, name: &str) {
    feed(
        m,
        seq,
        ts,
        "unknown",
        &format!("[Sun Oct 25 18:09:58 2026] You say, 'Hail, {name}'"),
    );
}

fn rows(m: &HailsModule) -> Value {
    m.snapshot()["state"].clone()
}

fn names(m: &HailsModule) -> Vec<String> {
    let rows = rows(m);
    rows.as_array()
        .expect("rows")
        .iter()
        .map(|r| r["name"].as_str().expect("name").to_string())
        .collect()
}

/// A hail files the name, its time and the zone the log last stated.
#[test]
fn a_hail_files_the_name_its_time_and_zone() {
    let mut m = HailsModule::new();
    let zone = json!({ "kind": "zone", "seq": 0, "ts": 1, "raw": "z", "zone": "Rathe Mountains" });
    m.on_event(&Event::from_json(&zone.to_string()).expect("object"), false);
    hail(&mut m, 1, 5_000, "Lord Ollix Everling");
    assert_eq!(
        rows(&m),
        json!([{ "key": "lord ollix everling", "name": "Lord Ollix Everling", "ts": 5_000, "zone": "Rathe Mountains" }])
    );
    assert_eq!(
        m.published_seq(),
        Some(2),
        "the cursor moves past the hail's seq"
    );
}

/// A re-hail moves the name to the end with its new time; other speech is no hail.
#[test]
fn a_rehail_moves_the_name_to_the_end() {
    let mut m = HailsModule::new();
    hail(&mut m, 1, 1_000, "a gnoll guard");
    hail(&mut m, 2, 2_000, "Grapok");
    hail(&mut m, 3, 3_000, "A gnoll guard");
    feed(
        &mut m,
        4,
        4_000,
        "unknown",
        "[Sun Oct 25 18:09:58 2026] You say, 'Hello there'",
    );
    assert_eq!(names(&m), ["Grapok", "A gnoll guard"]);
    assert_eq!(rows(&m)[1]["ts"], 3_000);
    assert_eq!(
        m.published_seq(),
        Some(4),
        "speech that is no hail announces nothing"
    );
}

/// The least recently hailed name falls off once the cap is reached.
#[test]
fn the_oldest_hail_falls_off_at_the_cap() {
    let mut m = HailsModule::new();
    for i in 0..=HAILS_CAP {
        let n = i64::try_from(i).expect("small");
        hail(&mut m, n, n, &format!("a mob {i}"));
    }
    let names = names(&m);
    assert_eq!(names.len(), HAILS_CAP);
    assert_eq!(names[0], "a mob 1");
    assert_eq!(names[HAILS_CAP - 1], format!("a mob {HAILS_CAP}"));
}

/// A known player's hail is never filed, and a row goes once its name turns out to be a player.
#[test]
fn known_players_are_not_hails() {
    let mut m = HailsModule::new();
    feed(
        &mut m,
        1,
        1_000,
        "unknown",
        "[Sun Oct 25 18:09:58 2026] Malkil tells you, 'inc'",
    );
    hail(&mut m, 2, 2_000, "Malkil");
    hail(&mut m, 3, 3_000, "Drywrought");
    hail(&mut m, 4, 4_000, "Grapok");
    assert_eq!(names(&m), ["Drywrought", "Grapok"]);
    feed(
        &mut m,
        5,
        5_000,
        "unknown",
        "[Sun Oct 25 18:09:58 2026] Drywrought has joined the group.",
    );
    assert_eq!(names(&m), ["Grapok"]);
    assert_eq!(m.published_seq(), Some(6), "a withdrawn row announces");
}

/// A rebirth clears the rows and the players it learned.
#[test]
fn a_rebirth_clears_everything() {
    let mut m = HailsModule::new();
    feed(
        &mut m,
        1,
        1_000,
        "unknown",
        "[Sun Oct 25 18:09:58 2026] Malkil tells you, 'inc'",
    );
    hail(&mut m, 2, 2_000, "Grapok");
    feed(&mut m, 3, 3_000, "epoch", "e");
    assert_eq!(rows(&m), json!([]));
    hail(&mut m, 4, 4_000, "Malkil");
    assert_eq!(names(&m), ["Malkil"]);
}
