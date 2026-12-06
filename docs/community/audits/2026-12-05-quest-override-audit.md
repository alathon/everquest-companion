# Quest override audit (2026-12-05)

Which of the quest review's AI overrides fix something a player needs, and which only restate or add detail to
what the rules already read. Offline: zero wiki requests, no model. Measured on `main_community` at 02559d870
(after the kill-list rule `yieldLists`), on the committed review store and the quest cache. Plan:
[../plans/2026-12-01-quests.md](../plans/2026-12-01-quests.md) (Q4 revised, D9 to D18). The loop:
[../agent/QUEST_REVIEW.md](../agent/QUEST_REVIEW.md).

The owner's question and direction (2026-12-05), word for word: "so, is our quest extraction script, and our ai
review not good? Remember we want to rely on scripting and repeatable code first, and the AI review override only
if it finds serious issues in our attempted step/node extraction"

Answer: the review works. The gap is the extraction. 376 of the 700 live overrides are on pages where the rules
read no steps at all: classic pages written as dialogue and prose, while the walkthrough reader reads only
numbered and bold-only lines. The bar is too low as well: today an additive reading becomes an override at once,
however little it adds. 196 overrides (28%) would not be needed under a SERIOUS-only bar (C).

## How measured

- The store: 753 reviews, 700 overrides (all live at their revision), 51 agrees, 2 flagged.
- Each live override was compared with the rules' output for the same page at the same revision using the repo's
  own `compareReading` (`scripts/sources/questReviewCompare.ts`: the same step pairing and field checks), against
  `loadCorpus`'s rule-read details (no review applied, no gate named). On top of that, a fixed rule set sorts each
  difference:
  - SERIOUS: a step the player needs that is missing or extra; a wrong NPC, item, zone, count or coin on a step;
    a different order between acts; a kind change between hand-in, kill and combine; the rules produced no steps
    or only prose.
  - MINOR: text; note, warn, role, giverLoc, sayLines; a handIn the final steps already carry; a split or a merge;
    a hail before a hand-in to the same NPC; a loot / kill / buy step that only says where a handed item comes
    from; a reward named on a step.
  - FACT: fields the owner's two lists do not name: quest-wide faction gates, prereqs, a step's gate, faction hits,
    say and optional, an NPC named on a get step, an item a step hands you that a later step uses.
- A page is SERIOUS when any difference is; else FACT when any difference is; else MINOR.
- Each serious act was traced to its wikitext line by a heuristic line finder (the most of the step's names, its
  verb breaking ties). About 50 lines were checked by eye. The line's shape names the pattern (B).
- "Retire" counts (B, E) are an upper bound: every serious act on the page is of that pattern, and the rule reads
  each one right.

## A. Counts

- Pages: SERIOUS 591, FACT only 29, MINOR only 80.
- SERIOUS split: 376 with no rule steps (373 none, 3 prose only); 215 with rule steps (124 walkthrough, 94
  checklist).
- 87 of the 376 no-step pages are already drawn right by the app's fallback (`sparseTemplate` in
  `src/shared/quests/questTemplate.ts`: one hand-in of `handIns` or `requiredItems` to the giver, with the same
  items and counts as the AI's one hand-in). Serious on screen: about 504; 13 more are only borderline serious
  (a kill where the rules said get; a talk whose say is already a rule say line; a travel to a zone a rule step
  names). About 491.
- Per field (SERIOUS / FACT / MINOR):
  - steps 691: 591 / 19 / 81
  - handIns 382: 228 / 13 / 141. All 228 serious ones are on no-step pages, where handIns feed the fallback. The
    141 minor ones only repeat items the steps carry.
  - factionGates 82: FACT (81 differ by the compare)
  - prereqQuests 42: FACT
  - giverLoc 137: MINOR
  - sayLines 2: MINOR
- SERIOUS kinds (pages):
  - a hand-in step missing 143
  - a talk that hands you an item 63
  - hand-in items missing on a step 54
  - a kill missing 51
  - a new item to get 48
  - a wrong kind 47 (steps: give<-get 43, kill<-get 30, kill<-loot 8, craft<-get 7)
  - an NPC missing 42
  - a combine missing 37
  - a missing item 16
  - a wrong hand-in item 14
  - a rule step wrong or invented 12
  - coin 11; order of acts 11; a talk to a new NPC 11; travel 11
  - wrong NPC 6, wrong zone 5, wrong count 5
- MINOR kinds (pages): handIns repeat 154, hail before a hand-in 150, giverLoc 137, a source step for a handed
  item 92, reward on a step 82, warn 50.

## B. The 10 patterns behind the SERIOUS pages

Ranked by the pages the pattern would retire alone; "touch" = pages where it appears.

| # | Pattern on the page | Retire / touch | Rule-realistic | Example (page: the line; rules; AI) |
| --- | --- | --- | --- | --- |
| B1 | No steps, and the fallback already draws the one hand-in | 87 / 87 | no rule needed (a bar change) | Indaria's Doll: the fallback shows "give A Doll to Indaria"; the AI adds "Loot A Doll from a shark". Jagged Pine Crook Staff: the AI adds a hail and a gnoll hunter kill to the fallback's hand-in. |
| B2 | Free prose: the act mid-paragraph, no sentence opens with it | 73 / 189 | no: reading | Shaman Skull Quests: "The three skulls drop from [[an iksar outcast]], found in the East Cabilis sewers..."; rules none; AI loots Logrin, Morgl and Waz Skull from an iksar outcast. Screaming Mace Quest: "The [[Brass Earring]] ... can be given to various slaves around Crushbone"; AI gives it to a dwarven smith. |
| B3 | The NPC asks in dialogue ("bring me X, Y and Z") | 65 / 156 | partly: 101 of 180 ask lines name every handed item word for word; the rest paraphrase | Froglok Tad Tongues: "Captain Nedar says, '... the return of four froglok tad tongues.'"; rules no steps; AI gives 4 Froglok Tad Tongue to Captain Nedar. Runescale Cloak Quest: Vilissia "I will need a Lizardscale Cloak ... and the three Runes of Scale"; AI gives both to Vilissia. |
| B4 | A sentence that opens with the act, but on an unlisted line, in a bold paragraph or in prose | 55 / 189 | yes: `readStepLine` already parses the grammar, only the line gate keeps it out. 267 of 396 such sentences name their items; 302 name the NPC or him/her | Plane of Sky Keys: "...he spawns once the [[Keeper of Souls]] dies. Hand him one [[Bird Whistle]] to get the [[Avian Key]]"; rules none; AI gives the Bird Whistle to Sirran for the key. The Summoning of Dread: "Give him a [[Greater Lightstone]] (He will accept at dubious) and [[Khrix`s Abomination]] will spawn..."; AI gives it to Khrix Fritchoff. |
| B5 | A list line outside a checklist (bullet, list under a lead-in, indented, numbered) | 27 / 67 | yes | Catfish Croak Sandwich Quest: "* [[Shrub Lettuce]] is dropped off [[Man Eating Shrub]]s in Swamp of No Hope."; rules none; AI loots it from a man eating shrub. Ranger Epic Quest: "** Purchase Scroll of [[Resurrection]]"; AI adds a buy step. |
| B6 | A checklist line the step reader misreads | 23 / 71 | yes, one rule per shape (plain-name item lists after a link; "[[X]] by handing [[NPC]] 5 pp and a [[Y]]"; two acts on one line) | Wizard Epic Quest: "Give [[Note to Arantir]] to [[Dargon]] ..., then hail him. Give him the Blue Crystal Staff, Gnarled Staff, and Staff of Gabstik."; rules give the Note only; AI gives all four, yielding the Magically Sealed Bag. Armor of the Priest Quests: "* [[Icon of the Reliant]] (... Give the note to Turgan in [[Lake Rathetear]] ...)"; rules "get Icon"; AI gives Turgan's Note to Turgan. |
| B7 | A say line, then "You receive [[X]]" (a talk that hands you an item) | 15 / 103 | yes for 66 of 117 (a receipt line within 6 lines names the item); 103 of the 117 says are already rule say lines | Taxes: "You say, 'I'll help with today's collections'" then "'''You receive a [[Tax Collection Box]].'''"; AI talks to Vicus Nonad, yielding the box. Jillin's Stew: "You say, 'I will take the stew.'"; AI talks to Blinza Toepopal, yielding the Carrot Stew. |
| B8 | Other: order only (11 pages), tables, lines not found | 10 / 29 | mixed | Chalice of Conquest Quest: talk, loot and give in another order than the rules'. |
| B9 | A combine step and its ingredients | 3 / 88 (+41 in the build order, E) | yes for 63 of 100 | Shakey's Stuffing: "*Combine the Sack of Cursed Hay and the Blessed Oil Flask in any non-cultural forge to create [[Sack of Writhing Hay]]"; rules none; AI adds a combine taking both. Tunare Symbol Quests: "*Brew the [[Magical Suspension Fluid]], [[Thick Caustic Fluid]], [[Pouch of Red Dust]], and the [[White Hellebore]] in a [[brew barrel]]"; rules a combine with no ingredients; AI names the four. |
| B10 | Items named on other lines ("give him these", "all four blades") | 1 / 13 | no: reading | Rogue Epic Quest: "Turn in all four blades to Vilnius the Small"; rules read no items; AI names the four from his speech. |

Combine steps in detail (B9, asked after the kill-list judge pass changed Monk Shackle Quests and Crusader's
Tests):
- 101 live overrides carry 181 combine steps; the rules have 45 on those pages.
- 94 overrides differ from the rules on a combine: 81 have a combine the rules lack (138 steps), 5 turn a rule
  step into a combine, 16 add ingredients to a rule combine (26 steps).
- Only 100 of the 181 AI combines state ingredients; 81 state none (51 pages). No brief asks for them, so readers
  and judges disagree from run to run.
- A rule could state them for 63 of the 100: 49 from the combine line's own links (`questCombine.ts`
  `consumedOn` already reads the links before the result and the container), 34 from the result's items.json
  recipe (`Corpus.ingredientsOf`). 16 are partly covered; 21 are named on other lines or in an NPC's speech.
- `handedCombines` only corrects handIns today; it writes no step.

## C. What a SERIOUS-only bar changes on screen

- 109 pages drop their override and show rule-read steps (95 walkthrough, 14 checklist). None loses a step the
  player needs. In the 7 MINOR pages read by eye the hand-in was already there; the AI added a hail, a loot
  source, a reward name or a giverLoc.
- The 29 FACT pages would lose facts unless those are kept as fields:
  - 9 quest-wide faction gates (Aviak Talons, Bone Chips Grobb, Bottle of Red Wine, Cleaner Clockwork, Knight Card
    Quest, Majik Power, Paladin Message, Rat Pelts, The Fisherman)
  - 9 pages with step faction hits; 1 prereq (Miners Pick); 3 optional marks; 7 source NPCs; 6 items a step hands
    you that a later step uses
- If the 87 fallback pages also count as fine (B1), they show the fallback's one hand-in. They lose 85 hail
  steps, 96 source steps (kill, loot, buy, get), 17 giverLocs, and 11 gates and 2 prereqs unless those are kept
  as fields.
- Total: 196 of 700 overrides not needed; about 504 kept.

## D. The proposed bar

An AI override keeps its `steps` only when `compareReading` finds at least one SERIOUS difference:
1. The rules have no non-bare step, and the reading differs from `sparseTemplate`: another NPC, other items or
   counts, two or more hand-ins, a talk that receives an item, or a combine.
2. A reading step the rules lack of kind give, kill, talk, craft or travel. Not counted:
   - a split: a rule step with the same NPC already carries its items;
   - a get, loot, buy or kill whose items are already on rule steps;
   - a talk that yields nothing, to an NPC a rule step, a say line or the giver already names.
3. A rule step with an NPC or items no reading step carries.
4. On a paired step: a different NPC, or an NPC added to a give, talk or kill; a handed item added or dropped; any
   count; a coin cost; a different zone; a kind change between hand-in, kill and combine.
5. A different order between paired give, kill, talk and craft steps.

Everything else is MINOR and is no reason for an override.
- A MINOR-only reading is stored as `agrees` with its minor differences listed. It feeds "Patterns worth a parser
  rule"; the screen does not change; the stored reading still lets a rule change be re-decided with no model.
- FACT fields stay as field-only patches that never replace rule steps: `factionGates` and `prereqQuests` as
  today; a step's gate, factions, say and optional carried onto the paired rule step the way `withReadingRoles`
  already carries `role` and `note`.
- An override retires as soon as no SERIOUS difference is left, even if MINOR ones remain.

## E. Rule build order

Greedy, rule-realistic patterns only, after the 87 the bar alone retires (B1). Cumulative SERIOUS pages retired:
1. B3, NPC ask -> a give step to the speaker: +65 (152).
2. B4, every sentence that opens with an act verb through `readStepLine`, with him/her meaning the last NPC named
   or speaking: +69 (221).
3. B7, a say line followed by "You receive [[X]]" -> a talk step that yields X: +44 (265).
4. B6, checklist shapes: +36 (301).
5. B9, the combine rule (a combine line is its own craft step; its needs are the line's links before the result
   plus the container, else the result's one items.json recipe): +41 (342).
6. B5, list lines outside a checklist: +40 (382).

These are upper bounds. At the hit rates in B (56 to 76%), the first three would retire about 110 to 130 rather
than 178. B2 and B10 (free prose, 74 pages alone) stay with the AI.

## F. Owner questions

Answered 2026-12-05 (via the coordinator): F1 MINOR; F2 MINOR (a source step); F3 yes, gates and prereqs kept; F4
yes; F5 after the combine rule: action sentences (B4), NPC asks (B3), say-then-receive (B7); F6 yes. Section D is
built ([../agent/QUEST_REVIEW.md](../agent/QUEST_REVIEW.md) "THE BAR"), with three SERIOUS cases the proof found:
words to say, a standing or a danger on a step that has no rule step to ride on.

- F1. A hail before a hand-in to the same NPC (150 overrides carry one) is MINOR here. The owner's SERIOUS
  list names "talk". Which?
- F2. A kill, loot or buy step that only says where a handed item comes from (92 overrides; the item card
  already shows its sources) is MINOR here. Agree? And kill<-get (30 steps, counted SERIOUS here): the same?
- F3. The 87 no-step pages the fallback already draws right: drop their overrides, keeping gates and
  prereqs as fields?
- F4. Keep FACT fields (gates, prereqs, step faction hits) as field patches over rule steps? This needs a
  small code change (the `withReadingRoles` route).
- F5. Which parser rule first: the sentence-opening act (B4), the NPC ask (B3) or the say-then-receive
  (B7)?
- F6. Combine: should the rule write the ingredients (the combine line, else the items.json recipe), and the
  briefs gain one line: "a combine stays its own step; its ingredients are its needs"?

## Scripts

Kept as text in [2026-12-05-quest-override-audit/](2026-12-05-quest-override-audit/). They were throwaway, not
code under `scripts/`.
- `dump.mts.txt`: live overrides plus the rules -> `live.json`.
- `classify.mts.txt`: SERIOUS / FACT / MINOR -> `classified.json`.
- `locate.mts.txt`: the line finder and line shapes.
- `patterns.mts.txt`: -> `acts.json`, `pagePatterns.json`.
- `rank2.mts.txt`: the families and the build order.
- `realism.mts.txt`: how closed each family's lines are.
- `combine.mts.txt`: the combine numbers.
- `inspect.mts.txt`: examples for one category.
- The bar's proof (2026-12-05, QUEST_REVIEW.md "THE BAR"; kept since as `quest-review.sh loss`), run after `redecide` and the pack build, with the pack
  from before saved in a folder: `bar-dry.mts.txt <out.json>` (what `redecide` would do, no writes),
  `bar-beforeafter.mts.txt <before dir> <out.json>` (every page that changed: lost steps and why each is not needed),
  then on that output `bar-facts.mts.txt <before dir> <out.json>` (gates, says, faction hits, optional),
  `bar-handins.mts.txt <out.json>` (a hand-in dropped from `handIns` still drawn) and `bar-warns.mts.txt <before
  dir>` (danger marks and notes).

To re-run:
1. Copy them to a scratch folder and drop `.txt`.
2. Replace `'REPO/` in the imports with the relative path from that folder to the repo root.
3. From the repo root, with Node 24 (`node --import tsx`), run in order: `dump.mts <dir>/live.json`, then
   `classify.mts <dir>`, `patterns.mts <dir>`, `rank2.mts <dir>` (`REALISTIC=1` for rule-realistic families
   only), `realism.mts <dir>`, `combine.mts`.
