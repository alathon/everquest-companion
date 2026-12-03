# sky-rune-names: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

See also: [sky-rune-count.md](sky-rune-count.md) (how runes are counted). This file covers how a
wind rune is NAMED on screen.

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-02 | owner | Wherever the app shows a Plane of Sky wind rune, name it the way the game's Currencies tab does: "<Name> Wind Rune" for one, "<Name> Wind Runes" otherwise (e.g. "Geza Wind Runes", "Neza Wind Rune"), never the item name "Wind Rune Geza", which is confusing. A bare name with no count reads "Geza Wind Rune". Display only: log matching, counts, wiki links and item lookups keep the real name. | built (branch `wind-rune-names`, not yet seen on screen): `shared/itemDisplayName.ts` applied where a name is drawn: the Sky tab (item table, required-item chips, Rune chip, shared items, Targets, hand-count hovers, Cleanup's hand line, search also matches the drawn name), the Sky quest overlay, the item card's title (every hover card), the Loot tab rows, search suggestions and drill-down title, the Overview's recent drops, notable pickups, the Mobs tab's drop rows, the zone loot overlay and the Event log's loot rows, the Quests tab's item buttons. Applied to all 15 runes the data names (the Currencies tab lists ten). |
