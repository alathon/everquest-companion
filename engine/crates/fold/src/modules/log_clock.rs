//! `logClock`: the log's own clock, `progression`'s `lastTs`, served apart so a clock tick is not a
//! progression fetch (efficiency review 2026-12-03 #2).
//!
//! `progression` used to move its announce cursor on every `lastTs` advance, which is once per
//! active log second, and every reader then re-fetched the whole snapshot (0.6 MB live, 3.2 MB with
//! log history merged in main) to learn one integer. Its cursor now moves on column changes only,
//! and this module carries the integer: `{ lastTs }`, a few bytes, announced on every advance. The
//! app puts it back into the progression snapshot it holds (`shared/progressionSettle.ts
//! withLogClock`), so a reader sees the same `lastTs` it saw before the split.
//!
//! THE SAME NUMBER AS `progression`'s, BY CONSTRUCTION: both see every event, both take the larger
//! `ts`, and both go back to 0 on a rebirth (`progression`'s `clear` resets its `Snap`) without
//! taking the boundary event's own `ts`. `tests/announce.rs` pins the two equal.

use crate::event::{Event, Kind};
use crate::EqModule;
use serde_json::{json, Value};

#[derive(Default, serde::Serialize, serde::Deserialize)]
pub struct LogClockModule {
    last_ts: i64,
    seq: i64,
    announce: crate::announce::Announce,
}

impl LogClockModule {
    pub fn new() -> Self {
        Self::default()
    }
}

impl EqModule for LogClockModule {
    crate::persist_state!(keep: [], shared: []);

    fn id(&self) -> &'static str {
        "logClock"
    }

    fn reset(&mut self) {
        self.last_ts = 0;
        self.seq = 0;
        self.announce.reset();
    }

    fn on_event(&mut self, ev: &Event, _live: bool) {
        self.seq = ev.seq();
        // A rebirth: `progression` clears, so its `lastTs` is 0 until the next event moves it.
        if ev.kind_of() == Kind::Epoch {
            self.last_ts = 0;
            self.announce.changed(self.seq);
            return;
        }
        if ev.ts() > self.last_ts {
            self.last_ts = ev.ts();
            self.announce.changed(self.seq);
        }
    }

    /// Moves on every advance of the log's clock, and on a rebirth.
    fn published_seq(&self) -> Option<i64> {
        Some(self.announce.cursor())
    }

    /// `{ lastTs }`: the newest event time folded, in epoch millis; 0 before the first.
    fn snapshot(&self) -> Value {
        json!({ "seq": self.seq, "state": { "lastTs": self.last_ts } })
    }
}
