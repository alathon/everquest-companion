//! `progression`'s Dungeon Crawl columns (owner, 2026-11-28: "the engine should read from the log
//! anything it can that helps get accurate data").
//!
//! `crawlTs`: one row per `You have completed the Dungeon Crawl and earned reward loot!`, the zone
//! read by timestamp against the zone bands like every other sample. `tokenTs`/`tokenStep`: the
//! reincarnation token's task lines as printed (`assigned`, `updated`, `held`), plus `given` for
//! the fifth crawl's `You have been given: Dungeon Crawlers Reincarnation Token`; the app joins them
//! to completions by second, so this module claims nothing about which crawl counted.

use super::progression::cap_drop;
use crate::event::{Event, Kind};
use serde::Serialize;

/// Crawls run a few dozen a week; this covers years.
const CRAWL_CAP: usize = 4_000;
const TOKEN_CAP: usize = 4_000;
/// The item the fifth eligible crawl hands over (no apostrophe, unlike the task's name).
const TOKEN_ITEM: &str = "Dungeon Crawlers Reincarnation Token";

#[derive(Debug, Clone, Default, Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Crawls {
    crawl_ts: Vec<i64>,
    token_ts: Vec<i64>,
    token_step: Vec<String>,
    #[serde(skip_serializing_if = "crate::persist::output_only", default)]
    dropped_crawl: bool,
    #[serde(skip_serializing_if = "crate::persist::output_only", default)]
    dropped_token: bool,
}

impl Crawls {
    /// Folds one event. True when a column moved.
    pub fn fold(&mut self, ev: &Event) -> bool {
        match ev.kind_of() {
            Kind::CrawlDone => {
                self.crawl_ts.push(ev.ts());
                true
            }
            Kind::CrawlToken => self.push_token(ev.ts(), ev.str("step").unwrap_or_default()),
            Kind::ItemReceived if ev.str("item") == Some(TOKEN_ITEM) => {
                self.push_token(ev.ts(), "given")
            }
            _ => false,
        }
    }

    fn push_token(&mut self, ts: i64, step: &str) -> bool {
        self.token_ts.push(ts);
        self.token_step.push(step.to_string());
        true
    }

    /// Enforce both caps. Returns how many entries went.
    pub fn trim(&mut self) -> i64 {
        let c = cap_drop(CRAWL_CAP, self.crawl_ts.len());
        self.crawl_ts.drain(0..c);
        let t = cap_drop(TOKEN_CAP, self.token_ts.len());
        self.token_ts.drain(0..t);
        self.token_step.drain(0..t);
        self.dropped_crawl |= c > 0;
        self.dropped_token |= t > 0;
        (c + t) as i64
    }

    /// The oldest instant both columns are still complete from, once either has dropped.
    pub fn floor(&self) -> Option<i64> {
        let crawl = self.crawl_ts.first().filter(|_| self.dropped_crawl);
        let token = self.token_ts.first().filter(|_| self.dropped_token);
        crawl.into_iter().chain(token).copied().max()
    }
}
