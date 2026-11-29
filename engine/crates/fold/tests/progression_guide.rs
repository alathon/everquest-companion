//! `progression`'s Leveling guide columns (owner, 2026-11-28): crawl completions and token task
//! lines, the XP event bonus bit, and every credited kill's name and joined experience.

use fold::event::Event;
use fold::modules::progression::ProgressionModule;
use fold::EqModule;
use serde_json::{json, Value};

fn fold(lines: &[&str]) -> Value {
    let mut m = ProgressionModule::new();
    for line in lines {
        m.on_event(&Event::from_json(line).expect("object"), false);
    }
    m.snapshot()["state"].clone()
}

#[test]
fn crawl_completions_and_token_steps_are_columns() {
    let s = fold(&[
        r#"{"kind":"zone","seq":0,"ts":1000,"raw":"[x] You have entered Kedge Keep.","zone":"Kedge Keep"}"#,
        r#"{"kind":"crawlToken","seq":1,"ts":2000,"raw":"[x] You have been assigned the task 'Dungeon Crawler's Reincarnation Token'.","step":"assigned"}"#,
        r#"{"kind":"crawlDone","seq":2,"ts":9000,"raw":"[x] You have completed the Dungeon Crawl and earned reward loot!"}"#,
        r#"{"kind":"crawlToken","seq":3,"ts":9000,"raw":"[x] Your task 'Dungeon Crawler's Reincarnation Token' has been updated.","step":"updated"}"#,
        r#"{"kind":"itemReceived","seq":4,"ts":9000,"raw":"[x] You have been given: Dungeon Crawlers Reincarnation Token","item":"Dungeon Crawlers Reincarnation Token","via":"given"}"#,
        r#"{"kind":"itemReceived","seq":5,"ts":9500,"raw":"[x] You have been given: Encoded Missive","item":"Encoded Missive","via":"given"}"#,
    ]);
    assert_eq!(s["crawlTs"], json!([9000]));
    assert_eq!(s["tokenTs"], json!([2000, 9000, 9000]));
    assert_eq!(s["tokenStep"], json!(["assigned", "updated", "given"]));
}

#[test]
fn a_bonus_line_sets_bit_4_and_the_old_bits_keep_their_meaning() {
    let s = fold(&[
        r#"{"kind":"expGain","seq":0,"ts":1000,"raw":"[x] You gain experience (with a bonus)! (2.5%)","party":false,"pct":2.5,"bonus":true}"#,
        r#"{"kind":"expGain","seq":1,"ts":2000,"raw":"[x] You gain party experience (with a bonus)!","party":true,"bonus":true}"#,
        r#"{"kind":"expGain","seq":2,"ts":3000,"raw":"[x] You gain experience! (1.5%)","party":false,"pct":1.5}"#,
    ]);
    assert_eq!(s["expFlag"], json!([4, 7, 0]));
}

#[test]
fn every_credited_kill_keeps_its_name_by_index_and_its_joined_experience() {
    let s = fold(&[
        r#"{"kind":"zone","seq":0,"ts":500,"raw":"[x] You have entered Befallen.","zone":"Befallen"}"#,
        r#"{"kind":"expGain","seq":1,"ts":1000,"raw":"[x] You gain experience! (2.5%)","party":false,"pct":2.5}"#,
        r#"{"kind":"death","seq":2,"ts":1000,"raw":"[x] You have slain a skeleton!","name":"a skeleton","bySelf":true}"#,
        r#"{"kind":"death","seq":3,"ts":5000,"raw":"[x] You have slain a ghoul!","name":"a ghoul","bySelf":true}"#,
        r#"{"kind":"expGain","seq":4,"ts":9000,"raw":"[x] You gain party experience (with a bonus)! (1.25%)","party":true,"pct":1.25,"bonus":true}"#,
        r#"{"kind":"death","seq":5,"ts":9000,"raw":"[x] You have slain a skeleton!","name":"a skeleton","bySelf":true}"#,
        r#"{"kind":"death","seq":6,"ts":9500,"raw":"[x] a rat has been slain by Bob!","name":"a rat","killer":"Bob"}"#,
    ]);
    assert_eq!(s["killNames"], json!(["a skeleton", "a ghoul"]));
    assert_eq!(s["killName"], json!([0, 1, 0]));
    assert_eq!(s["killExpPct"], json!([2.5, -1.0, 1.25]));
    assert_eq!(s["killExpFlag"], json!([0, -1, 6]));
    assert!(s.get("killNameAt").is_none());
}
