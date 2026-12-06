//! What the Gaps module builds from the knowledge it is handed at install
//! ([`crate::EqModule::install_knowledge`]): the committed item, mob and quest data, indexed. A
//! function of that data alone, never of the log, so it is not fold state: a checkpoint leaves it
//! out (`crate::persist`) and a restored module keeps the one its own install built.

use std::collections::HashSet;
use std::sync::Arc;

use super::notices::Notices;
use super::quest_givers::QuestGivers;
use crate::knowledge::Knowledge;
use crate::modules::gaps_keys::{loose_key, spell_gap_key, ItemIndex};
use crate::modules::gaps_names::MobNames;
use crate::modules::gaps_suggest::{item_candidates, Candidate};

#[derive(Default)]
pub(super) struct Installed {
    /// The lookups themselves; `None` until installed, which is every construction but the
    /// production one, and then nothing is checked.
    pub(super) knowledge: Option<Arc<dyn Knowledge>>,
    /// Every key the committed item database is keyed by, exactly and loosely (`gaps_keys.rs`).
    pub(super) items: ItemIndex,
    /// The same keys with their pages, for a near-miss suggestion — see `gaps_suggest.rs`.
    pub(super) item_candidates: Vec<Candidate>,
    /// Every effect an item states, under [`loose_key`]: a cast of one is a known spell.
    pub(super) item_effects: HashSet<String>,
    /// The mob catalog's names under the wiki's spellings — see `gaps_names.rs`.
    pub(super) mob_names: MobNames,
    /// Pages with a not-Legends or deletion notice, for the Notices domain (`gaps_notices.rs`).
    pub(super) notices: Notices,
    /// NPC pages lacking a quest their NPC gives (`gaps_quest_givers.rs`).
    pub(super) quest_givers: QuestGivers,
}

impl Installed {
    pub(super) fn new(k: &Arc<dyn Knowledge>) -> Self {
        let index = k.gap_index();
        let effect_key = |n: &String| loose_key(&spell_gap_key(n));
        Installed {
            knowledge: Some(Arc::clone(k)),
            items: ItemIndex::new(&index.item_pages).with_redirects(&index.item_redirects),
            item_candidates: item_candidates(&index.item_pages),
            item_effects: index
                .item_effects
                .iter()
                .map(|(n, _)| effect_key(n))
                .collect(),
            mob_names: MobNames::new(&index.mob_names)
                .with_redirects(&index.mob_redirects)
                .with_zone_splits(&index.mob_pages, &index.mob_zone_splits),
            notices: Notices::new(&index),
            quest_givers: QuestGivers::new(&index),
        }
    }
}
