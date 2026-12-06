//! The journal format, line by line: framing, the header's claim on its file, the replay rules, and
//! what a damaged or cut-short journal leaves standing.

use super::*;
use fold::modules::resist::ledger_file::read_ledger;

const BASE: &str = r#"{"version":3,"sources":[{"key":"archive:x","rows":[{"mobKey":"a bat","spellKey":"malosi","family":"cast","casterKind":"self","casterLevel":51,"mobLevel":20,"debuffs":"","rank":0,"overchannel":false,"week":"2026-W34","resist":4,"land":7,"dmg":{"9":2},"firstTs":1000,"lastTs":2000}]},{"key":"me_server","rows":[{"mobKey":"a rat","spellKey":"malosi","family":"cast","casterKind":"self","casterLevel":51,"mobLevel":20,"debuffs":"","rank":0,"overchannel":false,"week":"2026-W34","resist":1,"land":1,"dmg":{},"firstTs":1000,"lastTs":2000}]}]}"#;

fn row(mob: &str, resist: i64) -> String {
    format!(
        r#"{{"mobKey":"{mob}","spellKey":"malosi","family":"cast","casterKind":"self","casterLevel":51,"mobLevel":20,"debuffs":"","rank":0,"overchannel":false,"week":"2026-W34","resist":{resist},"land":1,"dmg":{{}},"firstTs":1000,"lastTs":2000}}"#
    )
}

fn journal(base: &str, records: &[String]) -> String {
    let mut text = header_line(&fingerprint(base));
    for r in records {
        text.push_str(&frame(r));
    }
    text
}

/// The buckets as `(key, [mobKey: resist])`, the shape every assertion here reads.
type Shape = Vec<(String, Vec<(String, i64)>)>;

fn shape(sources: &[LedgerSource]) -> Shape {
    sources
        .iter()
        .map(|s| {
            (
                s.key.clone(),
                s.rows
                    .iter()
                    .map(|r| (r.mob_key.clone(), r.resist))
                    .collect(),
            )
        })
        .collect()
}

fn replayed(base: &str, journal: &str) -> (Shape, Replay) {
    let mut sources = read_ledger(base).sources;
    let replay = replay(
        &mut sources,
        None,
        &fingerprint(base),
        journal,
        NewBucket::Sorted,
    );
    (shape(&sources), replay)
}

#[test]
fn a_line_carries_its_own_fingerprint_and_a_changed_byte_fails_it() {
    let line = frame(r#"{"seq":1,"sources":[]}"#);
    assert!(line.ends_with('\n'));
    let body = line.trim_end_matches('\n');
    assert_eq!(unframe(body), Some(r#"{"seq":1,"sources":[]}"#));
    assert_eq!(unframe(&body.replace("\"seq\":1", "\"seq\":2")), None);
    assert_eq!(unframe("no fingerprint here"), None);
}

#[test]
fn ops_replace_and_insert_in_order_and_a_new_bucket_takes_its_sorted_place() {
    let r1 = format!(
        r#"{{"seq":1,"sources":[{{"key":"me_server","ops":[["r",0,{}],["i",0,{}],["i",2,{}]]}}]}}"#,
        row("a rat", 5),
        row("a bat", 1),
        row("a wolf", 2)
    );
    let r2 = format!(
        r#"{{"seq":2,"sources":[{{"key":"b_server","all":[{}]}}]}}"#,
        row("a gnoll", 3)
    );
    let (got, how) = replayed(BASE, &journal(BASE, &[r1, r2]));
    assert_eq!(
        how,
        Replay {
            applied: 2,
            ending: Ending::Clean
        }
    );
    assert_eq!(
        got,
        vec![
            ("archive:x".to_owned(), vec![("a bat".to_owned(), 4)]),
            ("b_server".to_owned(), vec![("a gnoll".to_owned(), 3)]),
            (
                "me_server".to_owned(),
                vec![
                    ("a bat".to_owned(), 1),
                    ("a rat".to_owned(), 5),
                    ("a wolf".to_owned(), 2)
                ]
            ),
        ]
    );
}

#[test]
fn a_journal_for_other_bytes_is_stale_and_changes_nothing() {
    let r1 = format!(
        r#"{{"seq":1,"sources":[{{"key":"me_server","all":[{}]}}]}}"#,
        row("a rat", 99)
    );
    let other = BASE.replace("\"resist\":4", "\"resist\":5");
    let (got, how) = replayed(&other, &journal(BASE, &[r1]));
    assert_eq!(how.ending, Ending::Stale);
    assert_eq!(how.applied, 0);
    assert_eq!(got, shape(&read_ledger(&other).sources));
    // No header at all, and an empty file, are the same answer.
    assert_eq!(replayed(BASE, "").1.ending, Ending::Stale);
    assert_eq!(replayed(BASE, "garbage\n").1.ending, Ending::Stale);
}

#[test]
fn a_cut_short_last_line_keeps_every_record_before_it() {
    let r1 = format!(
        r#"{{"seq":1,"sources":[{{"key":"me_server","ops":[["r",0,{}]]}}]}}"#,
        row("a rat", 2)
    );
    let r2 = format!(
        r#"{{"seq":2,"sources":[{{"key":"me_server","ops":[["r",0,{}]]}}]}}"#,
        row("a rat", 3)
    );
    let whole = journal(BASE, &[r1.clone(), r2]);
    let one = journal(BASE, &[r1]);
    // Every cut inside the second line, its newline included, leaves exactly the first record.
    for cut in one.len()..whole.len() {
        let (got, how) = replayed(BASE, &whole[..cut]);
        let expect_clean = cut == one.len();
        assert_eq!(how.applied, 1, "cut at {cut}");
        assert_eq!(
            how.ending,
            if expect_clean {
                Ending::Clean
            } else {
                Ending::Damaged
            },
            "cut at {cut}"
        );
        assert_eq!(got[1].1, vec![("a rat".to_owned(), 2)], "cut at {cut}");
    }
}

#[test]
fn a_damaged_line_ends_the_replay_even_with_good_lines_after_it() {
    let r = |n: i64| {
        format!(
            r#"{{"seq":{n},"sources":[{{"key":"me_server","ops":[["r",0,{}]]}}]}}"#,
            row("a rat", n)
        )
    };
    let text = journal(BASE, &[r(2), r(3), r(4)]);
    let damaged = text.replacen("\"resist\":3", "\"resist\":8", 1);
    let (got, how) = replayed(BASE, &damaged);
    assert_eq!(
        how,
        Replay {
            applied: 1,
            ending: Ending::Damaged
        }
    );
    assert_eq!(got[1].1, vec![("a rat".to_owned(), 2)]);
}

#[test]
fn a_record_that_cannot_land_is_not_half_applied() {
    // The first op lands, the second is past the end: neither is applied.
    let bad = format!(
        r#"{{"seq":1,"sources":[{{"key":"me_server","ops":[["r",0,{}],["r",5,{}]]}}]}}"#,
        row("a rat", 7),
        row("a rat", 8)
    );
    let (got, how) = replayed(BASE, &journal(BASE, &[bad]));
    assert_eq!(
        how,
        Replay {
            applied: 0,
            ending: Ending::Damaged
        }
    );
    assert_eq!(got[1].1, vec![("a rat".to_owned(), 1)]);
    // Two changes to one bucket in one record are not a shape the writer makes.
    let twice =
        r#"{"seq":1,"sources":[{"key":"me_server","all":[]},{"key":"me_server","all":[]}]}"#
            .to_owned();
    assert_eq!(
        replayed(BASE, &journal(BASE, &[twice])).1.ending,
        Ending::Damaged
    );
    // Ops on a bucket the file does not hold insert from nothing, or fail.
    let ghost = format!(
        r#"{{"seq":1,"sources":[{{"key":"ghost","ops":[["r",0,{}]]}}]}}"#,
        row("a rat", 1)
    );
    assert_eq!(
        replayed(BASE, &journal(BASE, &[ghost])).1.ending,
        Ending::Damaged
    );
}

#[test]
fn compaction_writes_the_apps_format_with_the_version_first_and_drops_empty_buckets() {
    let r1 = r#"{"seq":1,"sources":[{"key":"me_server","all":[]}]}"#.to_owned();
    let (text, how) = compact_ledger(BASE, &journal(BASE, &[r1]));
    assert_eq!(how.ending, Ending::Clean);
    let text = text.expect("something to write");
    assert!(
        text.starts_with(r#"{"version":3,"sources":[{"key":"archive:x""#),
        "{text}"
    );
    assert!(
        !text.contains("me_server"),
        "an empty bucket is never written: {text}"
    );
    // Nothing applied, nothing to write; and a base this build must not write over is left alone.
    assert!(compact_ledger(BASE, "").0.is_none());
    let newer = r#"{"version":4,"sources":[]}"#;
    let r = r#"{"seq":1,"sources":[{"key":"me_server","all":[]}]}"#.to_owned();
    assert!(compact_ledger(newer, &journal(newer, &[r])).0.is_none());
}

#[test]
fn the_overlay_replay_takes_each_records_clock_and_appends_a_new_bucket() {
    let base = r#"{"version":2,"updatedAt":"2026-08-19T16:21:54.000Z","sources":[{"key":"z_server","messages":[{"text":"You feel much faster.","role":"landing","spells":[{"spell":"Alacrity","count":3}]}]}]}"#;
    let r1 = r#"{"seq":1,"updatedAt":"2026-12-05T10:00:00.000Z","sources":[{"key":"a_server","all":[{"text":"Your skin turns to stone.","role":"landing","spells":[{"spell":"Stoneskin","count":1}]}]}]}"#.to_owned();
    let r2 = r#"{"seq":2,"updatedAt":"2026-12-05T10:01:00.000Z","sources":[]}"#.to_owned();
    let mut text = header_line(&fingerprint(base));
    text.push_str(&frame(&r1));
    text.push_str(&frame(&r2));
    let (merged, how) = compact_overlay(base, &text);
    assert_eq!(
        how,
        Replay {
            applied: 2,
            ending: Ending::Clean
        }
    );
    let merged = merged.expect("something to write");
    assert!(
        merged.starts_with(
            r#"{"version":2,"updatedAt":"2026-12-05T10:01:00.000Z","sources":[{"key":"z_server""#
        ),
        "{merged}"
    );
    let a = merged.find("a_server").expect("the new bucket");
    let z = merged.find("z_server").expect("the old bucket");
    assert!(z < a, "a new overlay bucket goes last: {merged}");
}
