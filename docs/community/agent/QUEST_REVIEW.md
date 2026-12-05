# Quest AI review

Plan: `../plans/2026-12-01-quests.md`, "Q4 (revised 2026-12-02)" (D9 to D18). Asks: `../requirements/quests.md`.
Checklist form: the `quest-review` skill (`.claude/skills/quest-review/SKILL.md`).

- Rules first. A quest page goes to an AI reader only when a deterministic need signal says the
  rules may have misread it (D18); every other in-era page gets a `rules` stamp, no model.
- Haiku reads; a reading that only ADDS to the rules (and names only what the page states)
  becomes an override at once. Sonnet judges only a reading that CONTRADICTS the rules.
- Validation (D14, amended after the trial): a name NOT ON THE PAGE is an invention and rejects
  the reading. A name on the page that our data lacks is kept as the page writes it and listed as
  `unresolved`; a count the page does not state with the item is dropped and listed there too.
- A step's `factions` and `warn` (D20). The rules fill them first, no model
  (`questStepFacts.ts`): a kill takes its mob page's hits (`from: 'mob'`), receipt lines under one
  turn-in go on that give step, a quest's only hand-in takes the catalog's hits, a closed danger
  list on the step's own line gives `warn`. The reader adds what the rules could not tie. A faction
  it names must be on the page (hard); an amount the page does not state with the faction, or signed
  against the direction, is dropped and listed; a `warn` longer than 120 characters or with a word of
  four or more letters the page lacks (`warnFault`) is dropped and listed, never a rejection.
  Compare: a change or a warn the rules lack is additive (an override, no judge); another
  direction or amount, or a rule change left out while others are stated, goes to the judge; a
  reading that states no factions makes no claim; a kill's mob hits are never compared.
- Both are settled on the FINAL steps whoever read them (an override's steps get the same rules), so
  they are outside `rulesHash`: adding them moved no stored hash (2026-12-02, no `rehash`).
- A gate whose line names no faction (2026-12-03, owner: The Fiery Avenger's "Standing: Warmly" node) is
  named by RULE on the final details, after any override (`questGateFaction.ts`: the page's one faction
  for a required standing, else the NPC's primary faction, `factionFrom` 'page' / 'npc'). The review's
  corpus builds WITHOUT it (`loadCorpus`: `buildQuestPack(..., { nameGates: false })`), so a reader is
  shown only what the page states, the compare and `rulesHash` see the rule-read gates, and no stored hash
  moved. An owner or AI override that states a gate's faction wins (a named gate is never renamed); that
  is the route for a gate the rule leaves unnamed or names wrong, never a hand edit of the data.
- A step's `role` (2026-12-03; first run 2026-12-04, below): on a line that names no NPC or item,
  `action` or `advice` (READER.md; owner: "the app only needs to show ACTION items"). Never compared, so
  it makes no override and sends no page to a judge; outside `rulesHash` (no rule step states one, so
  no stored hash moved and nothing became due: `status` unchanged). The pack carries a stored reading's
  labels onto the steps they pair with at the page's current revision (`withReadingRoles`,
  questReviewStore.ts); an override's own steps carry theirs. The app reads the label before its own
  rules (`src/shared/quests/questStepRole.ts`). Getting labels means new readings: `prepare --pages=`
  of the pages with such lines (49 pages, ~200k tokens of wikitext, measured 2026-12-03; every in-era
  page ~770k), and a new reading replaces the stored one and is decided again (47 of the 49 carry a
  live AI override), so it is the owner's call.
- The role run (2026-12-04, owner's go). Scope: the in-era pages (current eras and Kunark) whose FINAL
  pack steps hold a step `isUnlinkedStep` (questStepRole.ts) is true for: 63 of 746 that day (53 current,
  10 Kunark), 106 such lines. A page with none gains nothing from a label (the app reads `role` only on
  those steps), so the rest were not read. Pick them with a scratch loop over `loadQuestPack` and pass
  the page ids to `prepare --pages=` (one run reads any era); no selector flag exists.
- What it gave: 68 pages read in two runs (5 retries of flagged outputs), 62 overrides re-decided, 0 left
  flagged. On the final steps: 116 lines that link nothing, 64 labelled (42 action, 22 advice), 44 left
  unlabelled because the step names an NPC or item (a `travel` / `other` step with an `npc` still draws a
  plain node; the reader leaves `role` off by the brief, the rules decide), 8 unlabelled with no name.
  11 labels differ from the rules: 10 advice where the rules said action ("Leads to the Thex Mallet
  Quest", "Optional side quest: ...", a judge's duplicate "Obtain Shackle of Dust" checkbox lines beside
  the real get steps), 1 action where the rules said advice (The Torrid Corruptor's "Quest for the
  Soulfire first, ending with..."). One label is doubtful: Spirit Aid's "Complete the Spirit Powder
  quest before the next step" read advice, so it rides as a note.
- Traps seen in the run: a Haiku reader left out the required `handIns` / `factionGates` on 4 pages and a
  judge wrote a gate with no `standing` (malformed, the stored review stands); telling the retry's
  subagents so in the prompt fixed all 5. Tokens (subagent totals, input and output, every turn):
  Haiku 1.56M, Sonnet 0.79M for the 68 pages; `prepare` estimated 248k of reader wikitext.
- Story lines (owner 2026-12-04: "filter them out, but make sure our AI agents extract anything important from
  it"). App side built (`src/shared/quests/questStoryNote.ts`, BRANCH_NOTES "STORY IS NO NOTE"): a closed-shape
  filter drops a note sentence that only tells the story and says nothing a later step does not. READER.md is
  NOT changed yet (a review was running on its own branch); this is what it should say, to adopt on the next
  branch that touches the review:
  - What the reader does today: `role` (READER.md, the `role` bullet) is only `action` / `advice`, and its
    `advice` examples include `"(narrative, not required)"`: story is filed with tips, never told apart. `text`
    is "the step in a few words", and the reader writes the story into it: all 15 notes the filter dropped on
    2026-12-04 sit on `stepsFrom: ai` pages, cut by the app from the reader's own `text` ("Tell Priestess Jahnda
    ...; she sends you to Nomsoe Jusagta", "Hand Blixkin Entopop the legs off Terrorantula; the author got no
    reward", "...; he tosses the teeth into a cask and gives his thanks").
  - `text`: the act only. Never append what the NPC says or does in reply, what it hands back (the step's
    `receives` says it), or the page writer's own tale.
  - Pull out every fact the story carries before dropping it: an NPC or place the player must go to that no step
    names becomes its own step (`talk` / `travel` with `npc` / `zone`: Mammoth Tusks' "he sends you to Loveal
    S`Nez" is the only pointer to her); an item asked for goes on the step that hands it over (`gives`) or a `get`
    step (`needs`); a danger is `warn` (as now); a time, a spawn or despawn, a condition, a place detail ("inside
    the Lion's Mane", "at night only", "he runs west and drops a bag") goes in a new step key `note` (at most 120
    characters, the page's words, checked like `warn` by `warnFault`).
  - `role: "story"` on a line that names no NPC or item and only tells the story ("(narrative, not required)",
    "LOTS of running around and giving people stuff"): move that example out of `advice`.
  - Code to change with it: READER.md (the `role` and `text` bullets, one worked-example line);
    `questReviewSchema.ts` (`role: oneOf(['action', 'advice', 'story'])` and `ReaderStep.role`, the `note`
    key) together with `QuestStep.role` in types.ts (the two types are assigned to each other: widening one alone
    fails `tsc`); the app's read already takes `'story'` (`QuestStatedRole`, questStepRole.ts) and the store
    carries a reading's labels as they are (`withReadingRoles`). Both stay outside `rulesHash`, so no stored hash moves; labels need new readings (the
    12 pages with a dropped note: Azraxs' Legacy, Blessed Oil Quest, Drolvarg Teeth, Peacekeeper Staff Quest,
    Polar Bear Cloak Quest, Ranger Epic Quest, Taxes, Telescope Lenses, Terrorantula Quest, The Broodling,
    Tribunal Initiate, Vasty Deep Water; plus the 49 pages of the `role` bullet), the owner's call.
  - Which wins in the app: an AI `role: 'story'` drops the line before any rule (built). An AI `advice` does NOT
    beat the filter today, because READER.md still files narrative under `advice`; once READER.md has `story`,
    make `advice` skip the filter (`questStepRole.ts`, the advice line's `withoutStory`) so the reader's
    judgement wins on a line it labelled. An AI `note` (once in the schema) is shown as written, never sifted:
    it is the reader's chosen fact, validated against the page. A linked step's tail comes from `text`, so a
    reader that keeps `text` to the act leaves the filter nothing to cut; the filter then serves rule-read pages
    and readings stored before the change.
- The danger mark means something that can hurt the player (owner, 2026-12-02). Every `warn`, rule or
  reading, is triaged on the final steps (`questWarnTriage.ts`, run by `withPageFacts`): it stays only
  in a shape of a closed list (an attack, aggro, KOS, being killed, guards that assist; items lost,
  eaten, stolen, consumed, not returned, no reward; all at once / same trade; a turn-in that fails;
  do not give; not while invisible / FD; becoming attackable; a spawned enemy; a trap). Otherwise it
  is a quiet `note` (a tip, a fight remark, a faction fact: the faction marks carry hits), or it goes
  when it is NPC dialogue (first person outside quotes) or empty. `note` is outside `rulesHash` like
  `warn`; `compare` counts a reading's warn against a rule step's warn or note alike. Measured on the
  first full review's data: 171 warns on 114 quests became 83 dangers (64 quests), 86 notes, 2
  dropped. A new danger shape is a code change with a test (`tests/questPackWarnTriage.test.mts`).
- An override is keyed to the page's wiki revision (`pageRev`) and the rules' output
  (`rulesHash`). It is applied only at that revision; a moved revision sends the page back.
  When the rules catch up, the override retires to a stamp. Owner and log overrides are never
  dropped silently: a moved revision lists them for a re-check.
- No script calls a model. No network, zero wiki requests. The app never calls a model.

## Before

- The delta is merged and `npm run build:quest-pack` has run (the cache and the pack are current).
- Any checkout: the quest cache and the pack are committed. Work in a branch off `main_community`.

## The loop

```
bash scripts/community/quest-review.sh prepare            # current eras; prints batches, tokens, the next step
#  spawn one Haiku subagent per batch in scripts/sources/cache/quest-review/todo/BATCHES.json
bash scripts/community/quest-review.sh compare            # schema, D14 validation, compare; additive -> override
#  spawn one Sonnet subagent per batch in scripts/sources/cache/quest-review/judge/BATCHES.json
bash scripts/community/quest-review.sh finish             # collect + build:quest-pack + validate-data + tests
git add scripts/sources/quest-review docs/community/ai-usage/ledger.jsonl src/renderer/src/data/eqlegends/quest*.json   # by name, with the data commit
```

- `prepare` flags: `--era=classic|nektropos|kunark|current` (default current: classic and
  Nektropos today, Kunark from `KUNARK_LAUNCH`), `--pages="A,B"` (titles or pageids; read even
  without a signal), `--limit=N` (neediest first: no steps, partial steps, prose steps),
  `--audit=N` (signal-free pages by a seeded shuffle, `--seed=`: N, default 20, but no more than
  10% of the pages selected, at least 5), `--fresh` (drop an open run). It refuses while a run is
  open (`run.json`).
- A page whose `{{Delete}}` tag gives a reason (`questHiddenByDefault`, hidden on screen by default) goes
  to no reader or audit unless `--pages` names it (2026-12-02); `prepare` lists them, `status` counts
  them ("wiki {{Delete}} with a reason left unread"). A stored reading is still compared again and a
  stamp still written, no model. A bare `{{Delete}}` is reviewed like any other page. 14 of the 17
  tagged pages carry an AI override from the first review; they were left alone.
- A page whose revision is unchanged but whose rules moved is compared again against its stored
  `reading` inside `prepare` (its out file is written from the store): no model, no todo file.
- Except a Sonnet ruling (2026-12-02): a judged review's `reading` is the READER's, so `compare`
  compares the stored override itself with the new rules (`carriedRuling`, questReviewDecide.ts):
  nothing left to differ retires it, only additive differences keep it re-stamped (cut to the
  fields that still differ), a contradiction goes to a judge again from the reading. Without this a
  rule change put the raw Haiku reading back over the judge's (The Cigar lost the judge's combine
  step). An AI override stored with no reading (3 older ones) is compared the same way and is never
  re-stamped away; one that contradicts the new rules is flagged with the `prepare --pages=` line
  that reads it again (Warrior Epic Quest lost its override to a plain stamp before this fix; the
  file was put back from git).
- A judge's ruling is NOT carried across a contradiction: when a rule change moves the hash of a
  page whose ruling contradicts the rules (it was judged because it does), the page needs a judge
  again even when the field that moved is another one. 2026-12-02 data pass: 15 current-era and 4
  Kunark rulings wait for a judge (most moved only by the new `giverLoc` rule) and stay unapplied
  until then; `status` shows them as "stored reading to compare again". Run: `prepare --audit=0`,
  `compare`, the Sonnet batches it names, `finish` (and the same with `--era=kunark`).
- `compare` reads zones by the zone table's names (`zoneEntryFromCatalog`: a reading's `East Karana`
  is the pack's folded `Eastern Plains of Karana`) and factions spacing-insensitively.
- Subagents: one per batch (about 10 pages / 120 KB of wikitext for readers, 6 for judges);
  several at once within the session's size guideline. Prompt to wrap around the brief:

  > You are a reader for the EQ Legends Companion quest review. Read
  > `scripts/sources/quest-review/READER.md` (JUDGE.md for a judge) and follow it exactly. Your
  > work files: <the batch's files>. For each, write the JSON it asks for to its `outPath`
  > (`finalPath` for a judge) with the Write tool. Read nothing else, edit nothing else, no web,
  > no outside knowledge of EverQuest. Reply with one line per page.

- `compare` and `collect` never throw a run away: a missing or malformed output flags the page
  and the rules stand; a flagged page with no stored review is picked again by the next `prepare`.
- The step is optional for a release: skipped, a changed page shows its rule-read version.

## The report (`collect` / `finish`)

- Counts: read, agreed, overrides (additive / judged), retired, flagged, stamps; need signals;
  the audit's error rate and, per wrong audit page, the differences ("signal to add?").
- `retired: <page>`: the rules now agree; the override became a stamp.
- Every LIVE override: page, by, reason, revision, note, `unresolved` when any, its eqlwiki edit
  link, then `wikiFix`. Hand these to the owner as the wiki edit list, the edit link above each
  suggested text.
- `unresolved` (advisory, never a rejection): `npc "lizardman": not in our data` means the page
  names it and our data has no page of that name: usually a Wiki Gaps row (a page the wiki or our
  scrape lacks), sometimes a spelling the parser should fold (a redirect). `count N of "X": ...
  dropped` means the page does not state the number with the item; the override keeps the item
  without the count. Pass the names on to the owner with the override; do not edit them away.
- `owner overrides to re-check`: owner or log overrides whose page moved; not applied until
  re-stamped (`owner --keep`) or rewritten.
- `Patterns worth a parser rule`: live overrides grouped by the signals that picked them and by
  reason, most common first. A common pattern is a parser fix, not a pile of overrides.

## Kunark ahead of the date

`bash scripts/community/quest-review.sh prepare --era=kunark --audit=0`, then the same loop. The
data ships and stays hidden by the era rule until Kunark is in (D13).

## Owner overrides (D15) and the log witness (D17)

- Write a JSON file: `{ "override": { <fields: steps, handIns, factionGates, prereqQuests,
  giverLoc, sayLines> }, "reason": "contradiction", "note": "...", "wikiFix": "..." }`, then
  `bash scripts/community/quest-review.sh owner --page="The Fiery Avenger" --file=<path>`.
  Validated like an AI override (names on the page and in our data). It REPLACES the page's AI
  review file: state every field you want overridden.
- Page moved: `owner --page="..." --keep` re-validates it against the new page and re-stamps it.
- `by: "log"` with `evidence` (log lines) for an override the owner's log proves. The log export
  (F4.9) will write `scripts/sources/cache/quest-review/witness/<pageid>.json`; `compare` puts it
  in the judge file, a judge reading resting on it is stored `by: "log"`. Evidence may hold only NPC
  dialogue, the player's own says, trade, loot, task and faction lines; chat is refused.
- Trust on screen and in the pack: log, then owner, then AI, then the rules.
- What could feed the witness (2026-12-03, not wired): the engine's turn-in rows now carry each trade's
  faction lines (`TurnInEvent.factions`, turnins.rs), and the Quests tab already ties them to a step
  (`questLogHits.ts`: a catalog hit the page places at no step, moved by that step's logged hand-in). An
  export would write, per page, the hand-in (NPC, items, time) and its faction lines as `evidence`, the
  step it proves as the override's `factions`; trade and faction lines are already on the allowed list.

## Names our data spells otherwise (2026-12-02)

A reader writes a name as the page does (`bandage` for the item `Bandages`, `Mistmoore`,
`TempleofSolusekRo`). The pack resolves it with no model (`scripts/sources/questResolve.ts`), the same
way for rule-read and override steps:

- Order: exact, case (MediaWiki's title folding, so before a redirect), the redirect cache, a link's
  `#fragment`, a leading a / an / the, the last word singular or plural (items and NPCs only), spacing
  and punctuation ignored (zones only, as `zoneKey` folds them). The
  first step that finds anything decides; two different records at that step is AMBIGUOUS and the
  name stays unresolved.
- Items and NPCs keep the page's spelling on the step (D14, and step ids stay put); the record's facts
  ride on the name's info: `QuestItemInfo.page` / `QuestNpcInfo.page` name the page found, sources,
  zone and position come from it. An NPC found by a looser spelling (page title with the article off,
  a plural) counts only when the quest's zones settle ONE page, a single page too (`Mammoths` is not
  the Surefall Glade `Mammoth`).
- A step zone is rewritten to the zone table's name (`withResolvedNames`, questPack.ts:
  `zoneEntryFromCatalog`, then the redirect cache: `Everfrost` is `Everfrost Peaks`).
- A faction name keeps the page's spelling (D14). Every lookup reads it through
  `questFactionName` (src/shared/quests/questFactionNames.ts): the `(Faction)` suffix off, then a
  committed alias table whose every row a committed source proves (a wiki redirect to the faction
  dump fixture's name, or the wiki's faction page; `tests/questsFactionNames.test.mts` checks each
  row), then `factionSquash` (questMarks.ts) for spelling. `standingFor`, `isIgnored` and any link
  call those. A faction the dump lacks (Kunark, Velious) is no misspelling and stays as written.
- The step zone is inside `rulesHash`: the fold moved 9 rule hashes when it came in (rule zones
  `Permafrost` and `Dalnir`, the mob catalog's spellings); `prepare` re-compares those with no model.
  `compare` keys factions spacing-insensitively (`TempleofSolusekRo` is `Temple of Solusek Ro`).
- What is left: `npx tsx scripts/quest-unresolved.mts` (wiki gap / generic / ambiguous / spell / not an
  NPC / place), kept in `../audits/2026-12-02-quest-data.md` for the Wiki Gaps list.

## Parser rules the first review's overrides asked for (2026-12-02 data pass)

Patterns the judges named, fixed in the rules so overrides can retire (measured on the rule output of
all 913 pages, the stored reviews re-compared by `prepare` with no model):

- A coin with a thousands comma and its unit run on (`Give 2,000pp`) was cut at the comma into `000
  platinum` by the step reader (`questStepLine.ts thingsOf`): 1 page (The Etched Stone). The catalog's
  `parseCoinCost` already read it whole (`quests.json` says `2000 platinum`), so no engine input moves.
- A combine whose result is handed in (`questCombine.ts`): the result is the hand-in, the ingredients
  are not. 12 pages read differently, all checked against the page: the 5 the judges named plus
  Collect Drops of Shadow, Ice Goblin Necklaces, Piranha Hunting, Skeleton Killing, The Painting,
  Trueshot Longbow Quest, Zombie Flesh Quest. Narrow on purpose: pages whose steps hand items over,
  checklist pages and pages of several quests (`... Quests`) are left alone; a warning or "completes
  the quest" after the combine is no hand-in (Shestar's Scaled Coif Quest keeps its Loose Scales).
- A hand-in bracket that says how the item is made (`(made via [[Blacksmithing]] 2 [[Small Pieces of
  Ore]] ...`, even unclosed) is no hand-in: part of the 12 (Supplies for the New Sebilisian Expedition).
- The giver's position in the giver's own sentence also reads `is located at -206, -677`, `may be
  found at 981.29, -101.52`, `located at (201,-243)` (`questInfo.ts`): 180 pages gain `giverLoc`; on the
  59 of them an override had read, 58 agree and one (The Seax) has the AI's x and y swapped against
  the page's `(553, -414)` in `/loc` order.

## When `rulesHash`'s definition changes

`rulesHash` is a hash of what the rules READ (no `pageId`, `pageRev`, `reviewRev`, `wikiDeleted`, step `id`
or `order`), so a change to how the files store a detail does not move it. When the definition itself
changes, run `bash scripts/community/quest-review.sh rehash` once and commit the re-stamped files:
every review at the page's current revision takes the new hash, no model. A flagged review with no
stored reading is left alone and listed with the `prepare --pages=...` command that reads it again.
Never run `rehash` to hide a change in what the rules read: that is what `prepare` re-compares.

## Into the pack

`applyQuestReviews(details, reviews, revs)` (`scripts/sources/questReviewStore.ts`) is the pack
builder's step: the override's fields replace the rule-read ones, `reviewRev` set, `stepsFrom`
`ai` / `owner` / `log` when steps are overridden. Stale (revision, or AI rules hash) and retired
overrides are skipped and counted.

## File map

- `scripts/community/quest-review.sh`: the one entry (`npm run quest:review -- <stage>`).
- `scripts/quest-review.mts`: the stages' CLI.
- `scripts/sources/questReviewSchema.ts`: reader / judge / owner / witness shapes and checkers.
- `scripts/sources/questReviewValidate.ts`: D14 names on the page (hard) and in our data (advisory), dropped counts, log evidence filter.
- `scripts/sources/questReviewText.ts`: the page as searchable text; where a count is stated.
- `scripts/sources/questReviewCompare.ts`: field-by-field compare, additive vs contradicting, `rulesHash`.
- `scripts/sources/questReviewSignals.ts`: the nine need signals (2026-12-02: `getNeverHandedIn`, a get /
  needs step whose item no step hands in or combines; `factionHitNoStep`, catalog changes, two or
  more give / kill steps, none carrying one from the page). `status` prints what each of the two adds
  on its own (measured that day: current eras 11 and 4 pages, Kunark 3 and 1).
- `scripts/sources/questStepFacts.ts`: the rules for a step's `factions` and `warn` (D20).
- `scripts/sources/questReviewTrim.ts`: the reader's cut of the page.
- `scripts/sources/questReviewSelect.ts`: era scope, page plan, audit shuffle, batches.
- `scripts/sources/questReviewDecide.ts`: what one output makes of a page.
- `scripts/sources/questReviewRun.ts`: `prepare`, `compare`. `questReviewCollect.ts`: `collect`, `status`, `rehash`, `owner`.
- `scripts/sources/questReviewWork.ts`: scratch paths, run state, corpus, ledger.
- `scripts/sources/questReviewStore.ts`: the review files, `applyQuestReviews`.
- `scripts/sources/questResolve.ts`: a name as the page spells it, found in our data; `scripts/quest-unresolved.mts`: what is left.
- `scripts/sources/quest-review/<pageid>.json`: the store (committed). `READER.md`, `JUDGE.md`: the briefs.
- `scripts/sources/cache/quest-review/{todo,out,judge,final,witness}/`, `run.json`: scratch (gitignored;
  `collect` empties all but `witness/`).
- `docs/community/ai-usage/ledger.jsonl`: one line per run.
- `tests/questReview*.test.mts`: recorded outputs, no model.

## When something goes wrong

- A subagent work file is written by `writeWorkFile` (`questReviewWork.ts`): valid JSON, one short line per
  value, the page text one line per list entry. Never write one compact: a file on one line cannot be
  read in parts, and a reader given 66 KB saw the first 52 KB and never the end of the page
  (2026-12-02, Qeynos Badge Quests; found by a judge that said so). The briefs tell the subagent to
  keep reading with `offset` until the file's last line.

- A reader wrote malformed JSON: `compare` prints `flagged: <page>: reader output malformed: ...`.
  Hand that page alone to a new reader (`prepare --pages="<page>" --fresh` after this run's
  `finish`), or leave it: the rules stand and the next run picks it again.
- Validation rejected a name: the flag lists `item "X": not on the page`: the subagent invented or
  "corrected" it. The override is not written (an additive reading is flagged, a judged one stays
  on the rules); the reading is stored, so a later rule change re-decides it with no model.
  `not in our data` is never a rejection: see `unresolved` above.
- A zone written as a list ("The Feerrott, Rathe Mountains"): checked place by place; the briefs
  say a zone is one place.
- The cache is behind the pack, or the data moved mid-run: `compare` flags `the page or the
  rules moved since prepare`. Run `npm run build:quest-pack`, then `prepare --fresh`.
- An override will not retire: the rules still read the page differently. `status` shows it
  live; the report's `wikiFix` is the page edit that retires it, or a parser rule (see Patterns).
  An owner override never retires by itself: rewrite or delete its file.
