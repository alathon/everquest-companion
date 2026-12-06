//! `factionLog`: the line shapes, the key, the fold, and what the snapshot serves where.

use super::{faction_key, is_factions_receipt, parse_line, FactionLogModule, Said, TAIL_SPAN_MS};
use crate::event::Event;
use crate::EqModule;
use serde_json::{json, Value};

const STAMP: &str = "[Sat Dec 05 00:43:59 2026]";

fn feed(m: &mut FactionLogModule, json: String) {
    m.on_event(&Event::from_json(&json).expect("a JSON object"), false);
}

fn line(m: &mut FactionLogModule, seq: i64, ts: i64, text: &str) {
    let raw = format!("{STAMP} {text}");
    feed(
        m,
        format!(r#"{{"kind":"unknown","ts":{ts},"seq":{seq},"raw":"{raw}"}}"#),
    );
}

fn receipt(m: &mut FactionLogModule, seq: i64, ts: i64) {
    let raw = format!("{STAMP} Outputfile Complete: Drywrought_oggok-WAR-Factions.txt");
    feed(
        m,
        format!(
            r#"{{"kind":"outputFile","ts":{ts},"seq":{seq},"raw":"{raw}","file":"Drywrought_oggok-WAR-Factions.txt"}}"#
        ),
    );
}

fn state(m: &FactionLogModule) -> Value {
    m.snapshot()["state"].clone()
}

#[test]
fn the_two_line_shapes_read_as_main_reads_them() {
    assert_eq!(
        parse_line("Your faction standing with Heretics has been adjusted by -5."),
        Some(("Heretics", Said::Adjust(-5)))
    );
    assert_eq!(
        parse_line("Your faction standing with Heretics has been adjusted by (+12)."),
        Some(("Heretics", Said::Adjust(12)))
    );
    assert_eq!(
        parse_line("Your faction standing with Ring of Scale could not possibly get any better."),
        Some(("Ring of Scale", Said::High))
    );
    assert_eq!(
        parse_line(
            "Your faction standing with Agents of Mistmoore could not possibly get any worse."
        ),
        Some(("Agents of Mistmoore", Said::Low))
    );
    assert_eq!(
        parse_line("Your faction standing with X has been adjusted by lots."),
        None
    );
    // Said in chat is not the game's line.
    assert_eq!(
        parse_line("Bob tells you, 'Your faction standing with X has been adjusted by 5.'"),
        None
    );
}

#[test]
fn a_factions_receipt_is_recognized_whatever_its_case() {
    assert!(is_factions_receipt(
        "Outputfile Complete: Drywrought_oggok-WAR-Factions.txt"
    ));
    assert!(is_factions_receipt(
        "outputfile complete: a-b-factions.TXT\r"
    ));
    assert!(!is_factions_receipt(
        "Outputfile Complete: Drywrought_oggok-Inventory.txt"
    ));
}

#[test]
fn the_key_folds_case_and_the_four_aliases() {
    assert_eq!(faction_key("  Heretics "), "heretics");
    assert_eq!(faction_key("Da Bashers"), "dabashers");
    assert_eq!(faction_key("Corrupt Qeynos Guard"), "corrupt qeynos guards");
}

#[test]
fn every_line_folds_into_all_and_a_pin_restarts_the_sum() {
    let mut m = FactionLogModule::new();
    line(
        &mut m,
        1,
        1_000,
        "Your faction standing with Heretics has been adjusted by -5.",
    );
    line(
        &mut m,
        2,
        2_000,
        "Your faction standing with heretics could not possibly get any worse.",
    );
    line(
        &mut m,
        3,
        3_000,
        "Your faction standing with Heretics has been adjusted by 2.",
    );
    line(
        &mut m,
        4,
        4_000,
        "Your faction standing with Da Bashers has been adjusted by 1.",
    );
    line(
        &mut m,
        5,
        5_000,
        "Your faction standing with DaBashers has been adjusted by 1.",
    );
    let s = state(&m);
    assert_eq!(s["firstTs"], 1_000);
    assert_eq!(s["count"], 5);
    assert_eq!(
        s["all"],
        json!([
            { "name": "Heretics", "cap": "low", "sum": 2, "hits": 3 },
            { "name": "Da Bashers", "cap": null, "sum": 2, "hits": 2 },
        ])
    );
    // A short log: every line is in the tail, as (gap from the last, name, what it said).
    assert_eq!(s["tail"]["from"], 0);
    assert_eq!(
        s["tail"]["rows"][0],
        json!([1_000 - (5_000 - TAIL_SPAN_MS), 0, -5])
    );
    assert_eq!(s["tail"]["rows"][1], json!([1_000, 1, "low"]));
}

#[test]
fn an_old_dump_is_folded_with_mains_rule_and_the_tail_keeps_a_day() {
    let mut m = FactionLogModule::new();
    let r = 10_000_000;
    line(
        &mut m,
        1,
        r - 1_000,
        "Your faction standing with A has been adjusted by 1.",
    );
    // In the receipt's own second: before it does not count, after it does.
    line(
        &mut m,
        2,
        r,
        "Your faction standing with A has been adjusted by 10.",
    );
    receipt(&mut m, 3, r);
    line(
        &mut m,
        4,
        r,
        "Your faction standing with A has been adjusted by 100.",
    );
    line(
        &mut m,
        5,
        r + 1_000,
        "Your faction standing with B has been adjusted by 7.",
    );
    // Two days later: the tail starts here.
    let late = r + 2 * TAIL_SPAN_MS;
    line(
        &mut m,
        6,
        late,
        "Your faction standing with A has been adjusted by 1000.",
    );
    let s = state(&m);
    assert_eq!(s["tail"]["from"], 4);
    assert_eq!(s["tail"]["rows"].as_array().map(Vec::len), Some(1));
    assert_eq!(
        s["sinceDump"],
        json!([{ "at": r, "rows": [
            { "name": "A", "cap": null, "sum": 1100, "hits": 2 },
            { "name": "B", "cap": null, "sum": 7, "hits": 1 },
        ], "pre": [[0, 10]] }])
    );
    assert_eq!(s["tail"]["receipts"], json!([]));
    // A dump inside the tail is not folded here: main reads the tail's lines and receipts.
    receipt(&mut m, 7, late);
    line(
        &mut m,
        8,
        late + 1_000,
        "Your faction standing with A has been adjusted by 1.",
    );
    let s = state(&m);
    assert_eq!(s["tail"]["receipts"], json!([[late, 5]]));
    assert_eq!(s["sinceDump"].as_array().map(Vec::len), Some(1));
}

/// A dump taken as the last thing of a session, play resumed two days later: no faction line lies
/// between the receipt and the tail, so the receipt sits at the tail's first index. It is still
/// older than the tail by its stamp, which is how main chooses, so it gets its fold (review
/// 2026-12-05: it got none, and main called that dump's window not complete).
#[test]
fn a_dump_with_no_line_between_it_and_the_tail_is_still_folded() {
    let mut m = FactionLogModule::new();
    let r = 10_000_000;
    line(
        &mut m,
        1,
        r - 1_000,
        "Your faction standing with A has been adjusted by 1.",
    );
    line(
        &mut m,
        2,
        r,
        "Your faction standing with A has been adjusted by 10.",
    );
    receipt(&mut m, 3, r);
    let late = r + 2 * TAIL_SPAN_MS;
    line(
        &mut m,
        4,
        late,
        "Your faction standing with A has been adjusted by 1000.",
    );
    let s = state(&m);
    assert_eq!(s["tail"]["from"], 2);
    assert_eq!(
        s["sinceDump"],
        json!([{ "at": r, "rows": [
            { "name": "A", "cap": null, "sum": 1000, "hits": 1 },
        ], "pre": [[0, 10]] }])
    );
    // A short log is all tail: main reads its lines and receipts, and no fold is served.
    let mut short = FactionLogModule::new();
    receipt(&mut short, 1, r);
    line(
        &mut short,
        2,
        late,
        "Your faction standing with A has been adjusted by 1.",
    );
    let s = state(&short);
    assert_eq!(s["tail"]["from"], 0);
    assert_eq!(s["tail"]["receipts"], json!([[r, 0]]));
    assert_eq!(s["sinceDump"], json!([]));
}

#[test]
fn the_cursor_moves_on_a_faction_line_or_receipt_and_not_on_other_lines() {
    let mut m = FactionLogModule::new();
    line(&mut m, 1, 1_000, "You have slain a rat!");
    let first = m.published_seq();
    line(&mut m, 2, 2_000, "You have slain a rat!");
    assert_eq!(m.published_seq(), first, "an unrelated line moves nothing");
    line(
        &mut m,
        3,
        3_000,
        "Your faction standing with A has been adjusted by 1.",
    );
    assert!(m.published_seq() > first);
    let before = m.published_seq();
    receipt(&mut m, 4, 4_000);
    assert!(m.published_seq() > before);
}

#[test]
fn the_lines_part_is_every_line_kept_and_nothing_else_is_a_part() {
    let mut m = FactionLogModule::new();
    line(&mut m, 1, 1_000, "You have slain a rat!");
    line(
        &mut m,
        2,
        2_000,
        "Your faction standing with Heretics has been adjusted by -5.",
    );
    receipt(&mut m, 3, 2_000);
    line(
        &mut m,
        4,
        3_000,
        "Your faction standing with Ring of Scale could not possibly get any better.",
    );
    line(
        &mut m,
        5,
        4_000,
        "Your faction standing with heretics has been adjusted by (+12).",
    );
    let part = m.snapshot_part("lines").expect("the lines part");
    assert_eq!(part["seq"], 5);
    assert_eq!(
        part["state"],
        json!({
            "firstTs": 1_000,
            "names": ["Heretics", "Ring of Scale", "heretics"],
            "lines": [[2_000, 0, -5], [3_000, 1, "high"], [4_000, 2, 12]],
        })
    );
    assert_eq!(state(&m)["count"], 3, "the snapshot keeps its own shape");
    assert!(m.snapshot_part("tail").is_none());
    assert!(m.snapshot_part("").is_none());
}
