//! Which spells the catalog says print a line: the parser's own landing tables (cast on you, cast
//! on other, wears off), owned and named by family key, so a reader that holds no parser can ask
//! the question the parser answers when it puts `candidates` on a `buffApply` or `buffWearOff`
//! (2026-12-06, the observed-messages miner's saved buckets: `fold::landing_owners`).
//!
//! Built off the finished tables, so the landing corrections the committed message overlay makes
//! (`overlay::derive_landing_corrections`, written into `cast_on_you` only) are in it, and matched
//! with the parser's own tail test ([`tail_target`]), which `SpellDb::match_cast_on_other` calls too.
//! One difference, on purpose: this answers EVERY spell whose tail the line ends with, where the
//! parser keeps the first table entry, because the question here is "may it be this spell's".

use super::{SpellDb, SuffixEntry};
use crate::jsstr::js_trim;
use crate::names::spell_canon_key;
use std::collections::HashMap;

/// The target a cast-on-other line names before `tail`, when the line ends with it, with the
/// parser's two rejections: an empty target, and one longer than 60 characters counted as JS does
/// (UTF-16 code units, not bytes and not chars).
pub(super) fn tail_target<'t>(text: &'t str, tail: &str) -> Option<&'t str> {
    if !(text.ends_with(tail) && text.len() > tail.len()) {
        return None;
    }
    let target = js_trim(&text[..text.len() - tail.len()]);
    (!target.is_empty() && target.encode_utf16().count() <= 60).then_some(target)
}

/// The parser's landing tables, by family key. See the module header.
#[derive(Debug, Clone, Default)]
pub struct LandingIndex {
    on_you: HashMap<String, Vec<String>>,
    wears_off: HashMap<String, Vec<String>>,
    on_other_by_last_word: HashMap<String, Vec<(String, Vec<String>)>>,
    on_other_unkeyed: Vec<(String, Vec<String>)>,
}

impl SpellDb {
    /// The landing tables as a [`LandingIndex`], owned: a fold keeps it beside its other
    /// construction inputs and borrows nothing from the parser.
    pub fn landing_index(&self) -> LandingIndex {
        let keys = |cands: &[usize]| -> Vec<String> {
            let mut out: Vec<String> = Vec::new();
            for &i in cands {
                let k = spell_canon_key(&self.spells[i].name);
                if !out.contains(&k) {
                    out.push(k);
                }
            }
            out
        };
        let map = |m: &HashMap<String, Vec<usize>>| -> HashMap<String, Vec<String>> {
            m.iter().map(|(t, c)| (t.clone(), keys(c))).collect()
        };
        let tails = |l: &[SuffixEntry]| -> Vec<(String, Vec<String>)> {
            l.iter().map(|e| (e.tail.clone(), keys(&e.cands))).collect()
        };
        LandingIndex {
            on_you: map(&self.cast_on_you),
            wears_off: map(&self.wears_off),
            on_other_by_last_word: self
                .cast_on_other_by_last_word
                .iter()
                .map(|(w, l)| (w.clone(), tails(l)))
                .collect(),
            on_other_unkeyed: tails(&self.cast_on_other_unkeyed),
        }
    }
}

impl LandingIndex {
    /// The spells the catalog says print `text` in `role` (`landing` or `wearsOff`), by family key;
    /// empty when it names none.
    pub fn owners(&self, text: &str, role: &str) -> Vec<String> {
        if role == "wearsOff" {
            return self.wears_off.get(text).cloned().unwrap_or_default();
        }
        let mut out = self.on_you.get(text).cloned().unwrap_or_default();
        let last_word = text.rsplit(' ').next().unwrap_or(text);
        let keyed = self
            .on_other_by_last_word
            .get(last_word)
            .into_iter()
            .flatten();
        for (tail, keys) in keyed.chain(self.on_other_unkeyed.iter()) {
            if tail_target(text, tail).is_none() {
                continue;
            }
            for k in keys {
                if !out.contains(k) {
                    out.push(k.clone());
                }
            }
        }
        out
    }
}
