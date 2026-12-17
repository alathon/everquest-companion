//! `knowledge.trade` — which spell scrolls one chat message offers, read by the Bazaar's parser
//! (`fold::modules::bazaar_offers`) against this corpus's items and the spell catalog.

use crate::Corpus;
use fold::knowledge::Knowledge;
use fold::modules::bazaar_offers::{scroll_index, scroll_offers, ScrollOffer};

impl Corpus {
    /// The name list is built on the first message asked about: a player nobody offers a scroll to
    /// never pays for it.
    #[must_use]
    pub fn offered_scrolls(&self, message: &str) -> Vec<ScrollOffer> {
        let names = self.trade_names.get_or_init(|| {
            let db = eqlog::spelldb::shared();
            scroll_index(self.item_names(), db.spells.iter().map(|s| s.name.as_str()))
        });
        scroll_offers(message, names)
    }
}

#[cfg(test)]
mod tests {
    use crate::Corpus;
    use fold::modules::bazaar_offers::Deal;

    #[test]
    fn a_scroll_is_read_among_the_real_items() {
        let corpus = Corpus::new();
        let read = |m: &str| {
            let offers = corpus.offered_scrolls(m);
            let rows = offers.into_iter().map(|o| (o.spell, o.deal, o.price));
            rows.collect::<Vec<_>>()
        };
        assert_eq!(
            read("WTS Rain Caller +2 11k / Spell: Call of Flame 9k"),
            [("Call of Flame".to_string(), Deal::Sale, Some(9000.0))]
        );
        // A price after an item is the item's own, never the scroll's.
        assert_eq!(
            read("WTS Spell: Call of Flame, Rain Caller +2 11k"),
            [("Call of Flame".to_string(), Deal::Sale, None)]
        );
        assert!(read("WTB Spell: Call of Flame 9k").is_empty());
        assert!(read("WTS Distillate of Clarity VI 500p a stack").is_empty());
    }
}
