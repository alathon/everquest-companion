//! `factionLog` over a fixture log, against the golden the TS model of the module produces
//! (`tests/factionLogFixture.mts`, checked by `tests/factionLogEngine.test.mts` against the same
//! file): one expected state binds the engine and the model main's tests stand on.
//!
//! `tests/fixtures/faction-log.log` is synthetic: three days, six factions (two spellings of one,
//! an aliased one, a cap run), parenthesized amounts, and seven dump receipts with a faction line
//! in the receipt's own second on either side, four older than the 25 h tail and three inside it.
//! Times in the golden are relative to `firstTs`, so it holds on any zone.

use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::{registered, ClusterDeps, Fold};
use serde_json::Value;
use std::path::PathBuf;

fn fixtures() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../tests/fixtures")
}

/// The module's state after the whole fold, every absolute time made relative to `firstTs`
/// (`factionLogFixture.mts relativeFactionLogState`).
fn folded_state() -> Value {
    let text =
        std::fs::read_to_string(fixtures().join("faction-log.log")).expect("the fixture log");
    let clock = Clock::new(Tz::get("America/Los_Angeles").unwrap());
    let parser = Parser::new(clock, None, Some("Primitive".to_string()));
    let mut fold = Fold::new(registered(ClusterDeps::default()), i64::MAX);
    for (seq, raw) in text.lines().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            fold.on_primary(
                &Event::from_json(ev.finish()).expect("a JSON object"),
                false,
            );
        }
    }
    let mut s = fold.registry.snapshot_of("factionLog").expect("the module")["state"].clone();
    let t0 = s["firstTs"].as_i64().expect("firstTs");
    let rel = |v: &mut Value| *v = Value::from(v.as_i64().expect("a time") - t0);
    rel(&mut s["firstTs"]);
    rel(&mut s["tail"]["baseTs"]);
    for r in s["tail"]["receipts"].as_array_mut().expect("receipts") {
        rel(&mut r[0]);
    }
    for d in s["sinceDump"].as_array_mut().expect("folds") {
        rel(&mut d["at"]);
    }
    s
}

#[test]
fn the_engine_serves_the_state_the_ts_model_expects() {
    let want: Value = serde_json::from_str(
        &std::fs::read_to_string(fixtures().join("faction-log.state.json")).expect("the golden"),
    )
    .expect("JSON");
    let got = folded_state();
    assert_eq!(
        got["count"], 309,
        "every faction line, none of the dump receipts"
    );
    assert_eq!(got["sinceDump"].as_array().map(Vec::len), Some(4));
    assert_eq!(got["tail"]["receipts"].as_array().map(Vec::len), Some(3));
    assert_eq!(got, want);
}
