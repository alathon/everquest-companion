//! `hails`: each mob the player hailed and when they last did (owner, 2026-11-28: an interaction is
//! a con, a hail, a kill or a trade). The Zone & loot overlay's Interaction sort reads it beside
//! `consider`, `kills`, `turnins` and `crafting` (`shared/zoneLootView.ts interactionMap`).
//!
//! - A hail is `You say, 'Hail, <name>'` on a line no parser family reads, as `gaps` reads it
//!   (`gaps_players.rs hail_of`). One row per name (`consider.rs mob_key`), newest last; a re-hail
//!   moves it to the end with its new time and spelling.
//! - BOUNDED: the newest `HAILS_CAP` names; the least recently hailed falls off the front.
//! - A known player is no mob: a name a chat, group or `/who` line showed to be a player (the same
//!   `Players` list `gaps` keeps) is never filed, and a row is withdrawn once its name turns out to
//!   be one.
//! - A rebirth clears the rows and the players, as `met` does; the zone a row is stamped with is
//!   world state and survives it.

use super::consider::mob_key;
use super::gaps_players::{hail_of, Players};
use crate::event::{Event, Kind};
use crate::message_overlay::message_text_of;
use crate::EqModule;
use serde::Serialize;
use serde_json::{json, Value};

/// How many hailed names are kept. `shared/hails.ts HAILS_CAP` is the same number.
pub const HAILS_CAP: usize = 1_000;

#[derive(Debug, Clone, Serialize, serde::Deserialize)]
struct HailRow {
    key: String,
    name: String,
    ts: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    zone: Option<String>,
}

#[derive(Default, serde::Serialize, serde::Deserialize)]
pub struct HailsModule {
    /// Oldest hail first.
    rows: Vec<HailRow>,
    players: Players,
    zone: Option<String>,
    seq: i64,
    announce: crate::announce::Announce,
}

impl HailsModule {
    pub fn new() -> Self {
        Self::default()
    }

    fn clear(&mut self) {
        self.rows.clear();
        self.players.clear();
    }

    /// A hail of `name` at `ts`: true when it was filed.
    fn hail(&mut self, name: &str, ts: i64) -> bool {
        let key = mob_key(name);
        if key.is_empty() || self.players.is_player(name) {
            return false;
        }
        self.rows.retain(|r| r.key != key);
        self.rows.push(HailRow {
            key,
            name: name.to_string(),
            ts,
            zone: self.zone.clone(),
        });
        if self.rows.len() > HAILS_CAP {
            self.rows.remove(0);
        }
        true
    }

    /// An unparsed line: a hail, or a line naming a player, whose row (if any) is withdrawn.
    fn line(&mut self, ev: &Event) -> bool {
        let text = message_text_of(ev.raw());
        if let Some(name) = hail_of(text) {
            return self.hail(name, ev.ts());
        }
        let Some(player) = self.players.line(text, ev.ts()) else {
            return false;
        };
        let key = mob_key(&player);
        let before = self.rows.len();
        self.rows.retain(|r| r.key != key);
        self.rows.len() != before
    }
}

impl EqModule for HailsModule {
    crate::persist_state!(keep: [], shared: []);

    fn id(&self) -> &'static str {
        "hails"
    }

    fn reset(&mut self) {
        self.clear();
        self.zone = None;
        self.seq = 0;
        self.announce.reset();
    }

    fn on_event(&mut self, ev: &Event, _live: bool) {
        self.seq = ev.seq();
        let changed = match ev.kind_of() {
            Kind::Epoch => {
                self.clear();
                true
            }
            Kind::Zone => {
                self.zone = ev.str("zone").map(str::to_string);
                false
            }
            // The player's own `/who` row names a player like any other (`gaps.rs`).
            Kind::Unknown | Kind::SelfWho => self.line(ev),
            _ => false,
        };
        if changed {
            self.announce.changed(self.seq);
        }
    }

    /// Moves on a hail, a withdrawn row or a rebirth. See [`crate::announce`].
    fn published_seq(&self) -> Option<i64> {
        Some(self.announce.cursor())
    }

    /// `[{ key, name, ts, zone? }]`, oldest hail first.
    fn snapshot(&self) -> Value {
        json!({ "seq": self.seq, "state": self.rows })
    }
}

#[cfg(test)]
#[path = "hails_tests.rs"]
mod tests;
