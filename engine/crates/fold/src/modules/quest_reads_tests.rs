use super::{read_key, Known, QuestReadsModule, ReadsFile, QUEST_READS_CAP, READS_JSON};
use crate::event::Event;
use crate::EqModule;
use serde_json::{json, Value};
use std::collections::HashMap;

/// The committed text of an item (questReads.json), as the game prints it.
fn text_of(item: &str) -> String {
    let file: ReadsFile = serde_json::from_str(READS_JSON).expect("questReads.json");
    file.reads.get(item).expect("a committed read text").clone()
}

fn feed(m: &mut QuestReadsModule, seq: i64, ts: i64, kind: &str, body: &str) {
    let raw = format!("[Sat Dec 05 14:46:11 2026] {body}");
    let line = json!({ "kind": kind, "seq": seq, "ts": ts, "raw": raw });
    m.on_event(&Event::from_json(&line.to_string()).expect("object"), false);
}

fn rows(m: &QuestReadsModule) -> Value {
    m.snapshot()["state"].clone()
}

/// The item's whole text, a plain line, files a read with its time; the cursor moves past it.
#[test]
fn a_known_text_files_a_read() {
    let mut m = QuestReadsModule::new();
    feed(
        &mut m,
        1,
        5_000,
        "unknown",
        &text_of("Burning Soul of the Pious"),
    );
    assert_eq!(
        rows(&m),
        json!([{ "ts": 5_000, "item": "Burning Soul of the Pious" }])
    );
    assert_eq!(m.published_seq(), Some(2));
}

/// Curly quotes, doubled spaces and case are read past: one text, typed two ways.
#[test]
fn quotes_spaces_and_case_are_read_past() {
    let mut m = QuestReadsModule::new();
    let typed = text_of("Burning Soul of the Virtuous")
        .replace('\'', "\u{2019}")
        .replace(". ", ".  ")
        .to_uppercase();
    feed(&mut m, 1, 7_000, "unknown", &typed);
    assert_eq!(rows(&m)[0]["item"], "Burning Soul of the Virtuous");
}

/// Never a prefix or a likeness: the souls share their opening words, so a cut-short text, a text
/// with more after it, and the shared opening alone are no read, and announce nothing.
#[test]
fn only_the_whole_text_is_a_read() {
    let mut m = QuestReadsModule::new();
    let pious = text_of("Burning Soul of the Pious");
    let cut = &pious[..pious.len() - 10];
    feed(&mut m, 1, 1_000, "unknown", cut);
    feed(&mut m, 2, 2_000, "unknown", &format!("{pious} And more."));
    feed(
        &mut m,
        3,
        3_000,
        "unknown",
        "As you stare into the fading embers within your palm, ",
    );
    assert_eq!(rows(&m), json!([]));
    assert_eq!(
        m.published_seq(),
        Some(0),
        "nothing filed, nothing announced"
    );
}

/// Only an unparsed line reads: the same words in a parsed line (a tell quoting it) are not the item's.
#[test]
fn a_parsed_line_is_no_read() {
    let mut m = QuestReadsModule::new();
    feed(
        &mut m,
        1,
        1_000,
        "loot",
        &text_of("Burning Soul of the Pious"),
    );
    assert_eq!(rows(&m), json!([]));
}

/// A text two items share names neither: a match must be unambiguous.
#[test]
fn a_shared_text_names_no_item() {
    let file = ReadsFile {
        reads: HashMap::from([
            ("Note A".to_string(), "The same words.".to_string()),
            ("Note B".to_string(), "the same  words.".to_string()),
            ("Note C".to_string(), "Other words.".to_string()),
        ]),
    };
    let known = Known::of(&file);
    assert_eq!(known.item_of("The same words."), None);
    assert_eq!(
        known.item_of("Other words.").map(String::as_str),
        Some("Note C")
    );
}

/// The key the builder writes against (`questReads.ts readKey`): quotes straightened, spaces folded.
#[test]
fn the_read_key_folds_quotes_and_spaces() {
    assert_eq!(
        read_key("  \u{201c}You\u{2019}ve  done\twell.\u{201d} "),
        "\"you've done well.\""
    );
}

/// Every read is a row, oldest first; the oldest falls off at the cap; a rebirth clears them.
#[test]
fn reads_are_capped_and_a_rebirth_clears_them() {
    let mut m = QuestReadsModule::new();
    let pious = text_of("Burning Soul of the Pious");
    for i in 0..=QUEST_READS_CAP {
        let n = i64::try_from(i).expect("small");
        feed(&mut m, n + 1, n * 1_000, "unknown", &pious);
    }
    let all = rows(&m);
    assert_eq!(all.as_array().expect("rows").len(), QUEST_READS_CAP);
    assert_eq!(all[0]["ts"], 1_000, "the oldest read fell off");
    let epoch = json!({ "kind": "epoch", "seq": 9_999, "ts": 1, "raw": "" });
    m.on_event(
        &Event::from_json(&epoch.to_string()).expect("object"),
        false,
    );
    assert_eq!(rows(&m), json!([]));
}
