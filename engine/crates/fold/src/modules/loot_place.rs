//! Where a loot happened (owner, 2026-12-15, on a Best in slot hover: "how do we know if it's from
//! the raid instance or the non-raid?"; "find a way to make it obvious if it's open world or raid
//! specific loot"). The `loot` module stamps each row with the place it stood in when the line was
//! folded: `raid`, `instance` or `open`, and `stay`, the time of the zone line that place began at.
//!
//! The instance rules are `crawl_kills.rs`'s, on the same measured lines (MEASURED.md, "Instance
//! lines"): `Player <You> creating instance <Zone> <Id>.` or `<Name> has asked you to join the
//! instance: <Zone line>.` before the zone line starts an instance; a `- Group` / `- Solo` zone line
//! starts one by itself and is the RAID instance (186 such stays in the owner's log, Aug 12 to
//! Dec 15, none printed a Dungeon Crawl completion); coming back to the unfinished, unremoved
//! instance's zone line inside `RESUME_MS` resumes it; anything else is the open world.
//!
//! An instance prints the open world's own zone line, so the SAME line again is read by where you
//! stood (fork #33; MEASURED.md, "Which side of an instance a repeated zone line is"): inside, it is
//! the step OUT into the zone's open version, unless a login came first (that puts you back in);
//! outside, it is the step back IN when the zone line before it was this zone's, and the open world
//! when you walked in from another zone. A `- Group` / `- Solo` line is never the open world's, so it
//! always resumes. The respawn clocks read the same tracker (`respawn_places.rs`).
//!
//! Whether an instance was a Dungeon Crawl is only known at its completion line, after many of its
//! loots. Rows are never rewritten (the app concatenates appended rows), so `stay` is the join: an
//! instance's `stay` is the `startTs` crawl_kills gives its run, and the app calls a row a crawl's
//! when a completed run starts at its `stay` (`shared/lootPlace.ts`). A completion in the open world
//! makes crawl_kills a run from that zone line, which is the open stay's `stay` too.

use super::crawl_kills::{invite_of, removed_of, EVIDENCE_MS, RESUME_MS};
use crate::jsfn::zone_tier;
use eqlog::names::id_key;

/// A notice or invite waiting for its zone line (`crawl_kills.rs Evidence`).
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
struct Evidence {
    ts: i64,
    zone: String,
    exact: bool,
    id: Option<i64>,
}

/// The newest instance, for a resume.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
struct Inst {
    zone: String,
    start: i64,
    /// The creation notice's number; an invite prints none.
    id: Option<i64>,
    done: bool,
    removed: bool,
    away_since: Option<i64>,
}

/// The place a loot row is stamped with.
#[derive(Debug, Clone, Copy, serde::Serialize, serde::Deserialize)]
pub struct Here {
    #[serde(with = "crate::persist::static_str")]
    pub place: crate::persist::Static,
    pub stay: i64,
}

#[derive(Debug, Default, serde::Serialize, serde::Deserialize)]
pub struct PlaceTrack {
    me: String,
    pending: Vec<Evidence>,
    inst: Option<Inst>,
    inside: bool,
    here: Option<Here>,
    /// The zone line before this one, and whether a login came since it.
    last_line: String,
    logged_in: bool,
}

fn is_raid_line(line: &str) -> bool {
    line.contains(" - Group") || line.contains(" - Solo")
}

impl PlaceTrack {
    /// `me` is the log's character name, when the file name gave one: only your own removal ends an instance.
    pub fn new(me: Option<&str>) -> Self {
        PlaceTrack {
            me: me.map(id_key).unwrap_or_default(),
            ..Self::default()
        }
    }

    /// Where the next loot row stands; none before the first zone line.
    #[must_use]
    pub fn here(&self) -> Option<Here> {
        self.here
    }

    pub fn clear(&mut self) {
        self.pending.clear();
        self.inst = None;
        self.inside = false;
        self.here = None;
        self.last_line.clear();
        self.logged_in = false;
    }

    /// The private instance you stand in: its own number, or the time it began when none was printed.
    #[must_use]
    pub fn private_id(&self) -> Option<i64> {
        let inst = self.inst.as_ref().filter(|_| self.inside)?;
        Some(inst.id.unwrap_or(inst.start))
    }

    /// `Welcome to EverQuest Legends!`: the next zone line is where you logged out, not a step.
    pub fn on_login(&mut self) {
        self.logged_in = true;
    }

    /// `Player <You> creating instance <Zone> <Id>.`: the base zone name and the number.
    pub fn on_create(&mut self, ts: i64, zone: &str, id: Option<i64>) {
        self.pending.push(Evidence {
            ts,
            zone: zone.trim().to_string(),
            exact: false,
            id,
        });
    }

    /// An unparsed line: an invite, or your removal from an instance.
    pub fn on_line(&mut self, ts: i64, text: &str) {
        if let Some(line) = invite_of(text) {
            self.pending.push(Evidence {
                ts,
                zone: line,
                exact: true,
                id: None,
            });
            return;
        }
        if let Some((who, zone)) = removed_of(text) {
            let place = zone_tier(zone).0;
            if self.me.is_empty() || id_key(who) != self.me {
                return;
            }
            if let Some(i) = self.inst.as_mut().filter(|i| zone_tier(&i.zone).0 == place) {
                i.removed = true;
            }
        }
    }

    /// The Dungeon Crawl completion: the instance it lands in does not resume.
    pub fn on_done(&mut self) {
        if let Some(i) = self.inst.as_mut().filter(|_| self.inside) {
            i.done = true;
        }
    }

    /// A zone line: start, resume or leave the instance.
    pub fn on_zone(&mut self, ts: i64, line: &str) {
        self.pending.retain(|e| ts - e.ts <= EVIDENCE_MS);
        let logged_in = std::mem::take(&mut self.logged_in);
        let before = std::mem::replace(&mut self.last_line, line.to_string());
        let matched = self.pending.iter().rposition(|e| {
            if e.exact {
                line == e.zone
            } else {
                zone_tier(line).0 == e.zone
            }
        });
        if let Some(at) = matched {
            let evidence = self.pending.remove(at);
            return self.start(ts, line, evidence.id);
        }
        if self.back_in(ts, line, &before, logged_in) {
            return self.resume(line);
        }
        if is_raid_line(line) {
            return self.start(ts, line, None);
        }
        if let Some(i) = self.inst.as_mut().filter(|_| self.inside) {
            i.away_since = Some(ts);
        }
        self.inside = false;
        self.here = Some(Here {
            place: "open",
            stay: ts,
        });
    }

    /// Is this zone line the running instance's, and not the open world's of the same name?
    fn back_in(&self, ts: i64, line: &str, before: &str, logged_in: bool) -> bool {
        let Some(i) = self.inst.as_ref() else {
            return false;
        };
        let live = !i.done
            && !i.removed
            && i.zone == line
            && i.away_since.is_none_or(|a| ts - a <= RESUME_MS);
        if !live || is_raid_line(line) {
            return live;
        }
        if self.inside {
            return logged_in;
        }
        zone_tier(before).0 == zone_tier(line).0
    }

    fn resume(&mut self, line: &str) {
        let Some(i) = self.inst.as_mut() else {
            return;
        };
        i.away_since = None;
        self.inside = true;
        self.here = Some(Here {
            place: if is_raid_line(line) { "raid" } else { "instance" },
            stay: i.start,
        });
    }

    fn start(&mut self, ts: i64, line: &str, id: Option<i64>) {
        self.inst = Some(Inst {
            zone: line.to_string(),
            start: ts,
            id,
            done: false,
            removed: false,
            away_since: None,
        });
        self.inside = true;
        self.here = Some(Here {
            place: if is_raid_line(line) { "raid" } else { "instance" },
            stay: ts,
        });
    }
}
