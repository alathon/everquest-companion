//! WHICH SPELLS THE CATALOG SAYS PRINT A LINE, and whether a line may be a given cast's (2026-12-06,
//! owner: "if the damage meters correctly calculate it why does the buffs tab not? ... we need to
//! keep things DRY").
//!
//! A landing sentence names no caster (`a gnoll is rent by a savage maw.`), so the one thing that
//! ties it to a cast is the catalog: the spells whose message it is. The landing gate
//! (`modules::buff_landing`) has always joined a landing to a cast that way: the parser's catalog
//! candidates for the line, matched to a cast anchor under `anchor_key`. The observed-messages miner
//! (`message_overlay`) did not: it filed every line within six seconds of YOUR cast under that cast,
//! so a group-mate's Puma Maw proc landing beside a Ranger's nuke read as the nuke's landing, served
//! "contradicts wiki" (measured 2026-12-06: 1,077 rows on the owner's history, `Heroic Leap I` ←
//! `Puma Maw` 2,951 times; Malkil's numbers in requirements/buff-tracking.md).
//!
//! This module is the rule both now read: [`landing_may_be`] (one of the line's catalog spells is
//! this cast's spell, or the catalog names no spell for it at all), over the parser's candidates
//! when the line is an event (the gate's input, read the gate's way) and over [`LandingOwners`] when
//! it is a stored message that no longer has its event (the miner's saved buckets and the committed
//! baseline). [`LandingOwners`] is built from the catalog's own sentences with the parser's suffix
//! derivation (`eqlog::spelldb::cast_on_other_suffix`) and the miner's tail test
//! ([`message_matches_other_suffix`]), the two functions that already define a match.

use crate::modules::buff_anchors::anchor_key;
use crate::spell_facts::message_matches_other_suffix;
use eqlog::names::spell_canon_key;
use eqlog::spelldb::{cast_on_other_suffix, SpellDb};
use std::collections::HashMap;

/// Whether a line whose catalog spells are `catalog` may be a cast of `spell`: the catalog names no
/// spell for it (a message only the log knows, which is what the miner exists to learn), or one of
/// them is `spell` under the landing gate's join key ([`anchor_key`]).
pub fn landing_may_be<S: AsRef<str>>(catalog: &[S], spell: &str) -> bool {
    if catalog.is_empty() {
        return true;
    }
    let want = anchor_key(spell);
    catalog.iter().any(|c| anchor_key(c.as_ref()) == want)
}

/// The catalog's sentences, inverted: line → the spells (family keys) that print it.
#[derive(Debug, Clone, Default)]
pub struct LandingOwners {
    /// `msg_cast_on_you` → keys.
    on_you: HashMap<String, Vec<String>>,
    /// The on-other form, bucketed by the suffix's last word (a line ends with its suffix, so its
    /// own last word picks the bucket): `(suffix, key)`.
    on_other: HashMap<String, Vec<(String, String)>>,
    /// `msg_wears_off` → keys.
    wears_off: HashMap<String, Vec<String>>,
}

fn last_word(s: &str) -> &str {
    s.rsplit(' ').next().unwrap_or(s)
}

fn push(map: &mut HashMap<String, Vec<String>>, text: &str, key: &str) {
    let keys = map.entry(text.to_string()).or_default();
    if !keys.iter().any(|k| k == key) {
        keys.push(key.to_string());
    }
}

impl LandingOwners {
    /// Every row of the catalog, rank siblings included (`Rune II` prints its own sentence).
    pub fn project(db: &SpellDb) -> Self {
        let mut out = LandingOwners::default();
        for s in &db.spells {
            let key = spell_canon_key(&s.name);
            if let Some(you) = s.msg_cast_on_you.as_deref() {
                push(&mut out.on_you, you, &key);
            }
            if let Some(suffix) = s.msg_cast_on_other.as_deref().and_then(cast_on_other_suffix) {
                let bucket = out.on_other.entry(last_word(&suffix).to_string()).or_default();
                if !bucket.iter().any(|(sx, k)| *sx == suffix && *k == key) {
                    bucket.push((suffix, key.clone()));
                }
            }
            if let Some(off) = s.msg_wears_off.as_deref() {
                push(&mut out.wears_off, off, &key);
            }
        }
        out
    }

    /// The spells the catalog says print `text` in `role` (`landing` or `wearsOff`), by family key;
    /// empty when it names none.
    pub fn of(&self, text: &str, role: &str) -> Vec<&str> {
        if role != "landing" {
            return self
                .wears_off
                .get(text)
                .map(|v| v.iter().map(String::as_str).collect())
                .unwrap_or_default();
        }
        let mut out: Vec<&str> = self
            .on_you
            .get(text)
            .map(|v| v.iter().map(String::as_str).collect())
            .unwrap_or_default();
        for (suffix, key) in self.on_other.get(last_word(text)).into_iter().flatten() {
            if message_matches_other_suffix(text, suffix) && !out.contains(&key.as_str()) {
                out.push(key);
            }
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_line_the_catalog_names_for_another_spell_is_not_your_casts() {
        let owners = LandingOwners::project(&eqlog::spelldb::shared());
        // A group-mate's Puma Maw proc, and a mob's lifetap landing on you.
        let maw = owners.of("a gnoll is rent by a savage maw.", "landing");
        assert_eq!(maw, vec!["puma maw"]);
        assert!(!landing_may_be(&maw, "Garrison's Mighty Mana Shock X"));
        assert!(landing_may_be(&maw, "Puma Maw"));
        let tap = owners.of("You feel your life force drain away.", "landing");
        assert!(tap.contains(&"lifetap"), "{tap:?}");
        assert!(!landing_may_be(&tap, "Heroic Leap I"));
        // A line the catalog names for no spell may still be yours: the miner learns those.
        let none = owners.of("You feel a tingle.", "landing");
        assert!(none.is_empty());
        assert!(landing_may_be(&none, "Heroic Leap I"));
        // The wears-off role reads the wear-off sentences.
        assert!(owners
            .of("You can no longer levitate.", "wearsOff")
            .contains(&"levitate"));
        assert!(owners.of("You can no longer levitate.", "landing").is_empty());
    }
}
