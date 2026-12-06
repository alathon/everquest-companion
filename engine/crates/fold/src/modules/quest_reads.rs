//! `questReads`: each time the log shows a quest item's text, the words a right-click prints (owner,
//! 2026-12-05, asked whether the app should read that text and tick required "right-click to read"
//! steps for every player: "sure tick it"). The Quests tab reads it beside `turnins`
//! (`shared/questReads.ts`, `questState.ts readVerdict`).
//!
//! - THE LINE. The game prints the item's text as a plain line, no prefix and no speaker:
//!   `[Sat Dec 05 14:46:11 2026] As you stare into the fading embers within your palm, ...` (the
//!   owner's log to 2026-12-05: Burning Soul of the Pious read 4 times, of the Virtuous once). Such a
//!   line parses as nothing, so only a KNOWN text says a line is a read: `questReads.json`, the text
//!   of each item a quest step says to read (`scripts/sources/questReads.ts`, from the item's page or
//!   the quest page's quote).
//! - THE MATCH is the whole text, equal after `read_key` (quotes straightened, whitespace folded, case
//!   ignored); never a prefix or a likeness: the three Burning Souls share their first 54 characters. A
//!   text two items share names neither (an unambiguous match or none).
//! - One row per read, oldest first, the newest `QUEST_READS_CAP` kept. A rebirth clears them.

use crate::event::{Event, Kind};
use crate::message_overlay::message_text_of;
use crate::EqModule;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::OnceLock;

/// How many reads are kept. `shared/questReads.ts QUEST_READS_CAP` is the same number.
pub const QUEST_READS_CAP: usize = 500;

/// The committed texts, one copy in the repo: the quest pack builder writes it.
const READS_JSON: &str =
    include_str!("../../../../../src/renderer/src/data/eqlegends/questReads.json");

#[derive(Deserialize)]
struct ReadsFile {
    reads: HashMap<String, String>,
}

/// The known texts by `read_key`, and the byte lengths a line must fall within to be worth a key.
struct Known {
    items: HashMap<String, String>,
    shortest: usize,
    longest: usize,
}

impl Known {
    fn of(file: &ReadsFile) -> Self {
        let mut by_key: HashMap<String, Vec<&String>> = HashMap::new();
        for (item, text) in &file.reads {
            by_key.entry(read_key(text)).or_default().push(item);
        }
        let items: HashMap<String, String> = by_key
            .into_iter()
            .filter_map(|(key, items)| match items.as_slice() {
                [one] => Some((key, (*one).clone())),
                _ => None,
            })
            .collect();
        let shortest = items.keys().map(String::len).min().unwrap_or(0);
        let longest = items.keys().map(String::len).max().unwrap_or(0);
        Self {
            items,
            shortest,
            longest,
        }
    }

    /// The item whose text this line is. A line far shorter or longer than every known text is
    /// skipped before any key is built (folding whitespace shrinks a line, a curly quote is 3 bytes
    /// for the key's 1), so the short lines that make up most of a log cost a length compare.
    fn item_of(&self, text: &str) -> Option<&String> {
        let len = text.len();
        if self.items.is_empty() || len * 2 < self.shortest || len > self.longest * 3 {
            return None;
        }
        self.items.get(&read_key(text))
    }
}

fn known() -> &'static Known {
    static KNOWN: OnceLock<Known> = OnceLock::new();
    KNOWN.get_or_init(|| {
        let file: ReadsFile =
            serde_json::from_str(READS_JSON).expect("questReads.json is not readable");
        Known::of(&file)
    })
}

/// The comparison key, `scripts/sources/questReads.ts readKey`: curly and back quotes straightened,
/// every whitespace run one space, trimmed, lower case.
pub fn read_key(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut space = false;
    for c in text.trim().chars() {
        if c.is_whitespace() {
            space = true;
            continue;
        }
        if space {
            out.push(' ');
            space = false;
        }
        match c {
            '\u{2018}' | '\u{2019}' | '\u{00b4}' | '`' => out.push('\''),
            '\u{201c}' | '\u{201d}' => out.push('"'),
            _ => out.extend(c.to_lowercase()),
        }
    }
    out
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ReadRow {
    ts: i64,
    item: String,
}

/// Saved by the fold checkpoint (P1) like every module: the reads and the cursor. The known texts are
/// a construction input, built from committed data, never saved.
#[derive(Serialize, Deserialize)]
pub struct QuestReadsModule {
    /// Oldest read first.
    rows: Vec<ReadRow>,
    #[serde(skip, default = "known")]
    known: &'static Known,
    seq: i64,
    announce: crate::announce::Announce,
}

impl Default for QuestReadsModule {
    fn default() -> Self {
        Self {
            rows: Vec::new(),
            known: known(),
            seq: 0,
            announce: crate::announce::Announce::default(),
        }
    }
}

impl QuestReadsModule {
    pub fn new() -> Self {
        Self::default()
    }

    /// An unparsed line: a read when it is a known item's whole text. True when a row was filed.
    fn line(&mut self, ev: &Event) -> bool {
        let Some(item) = self.known.item_of(message_text_of(ev.raw())) else {
            return false;
        };
        self.rows.push(ReadRow {
            ts: ev.ts(),
            item: item.clone(),
        });
        if self.rows.len() > QUEST_READS_CAP {
            self.rows.remove(0);
        }
        true
    }
}

impl EqModule for QuestReadsModule {
    crate::persist_state!();

    fn id(&self) -> &'static str {
        "questReads"
    }

    fn reset(&mut self) {
        self.rows.clear();
        self.seq = 0;
        self.announce.reset();
    }

    fn on_event(&mut self, ev: &Event, _live: bool) {
        self.seq = ev.seq();
        let changed = match ev.kind_of() {
            Kind::Epoch => {
                self.rows.clear();
                true
            }
            Kind::Unknown => self.line(ev),
            _ => false,
        };
        if changed {
            self.announce.changed(self.seq);
        }
    }

    /// Moves on a read or a rebirth. See [`crate::announce`].
    fn published_seq(&self) -> Option<i64> {
        Some(self.announce.cursor())
    }

    /// `[{ ts, item }]`, oldest read first.
    fn snapshot(&self) -> Value {
        json!({ "seq": self.seq, "state": self.rows })
    }
}

#[cfg(test)]
#[path = "quest_reads_tests.rs"]
mod tests;
