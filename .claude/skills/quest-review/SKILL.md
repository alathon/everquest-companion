---
name: quest-review
description: Run the AI review of the Quests tab's data (Haiku readers, Sonnet judges, overrides keyed to the wiki revision) with scripts/community/quest-review.sh. Use after a wiki delta, when the owner asks to review quests with AI, to pre-analyse an era (Kunark), to write or re-check an owner override, or to see which overrides can retire.
---

# The quest review

The checklist. Detail, file map and troubleshooting: `docs/community/agent/QUEST_REVIEW.md`.
Plan: `docs/community/plans/2026-12-01-quests.md`, Q4 revised (D9 to D18).

## Before

- The delta is merged and `npm run build:quest-pack` has run. Work on a branch off `main_community`.
- Cache only: zero wiki requests, no network. No script calls a model; you spawn the subagents.

## Run it

```
bash scripts/community/quest-review.sh status                 # what is due, per signal and era
bash scripts/community/quest-review.sh prepare                # or --era=kunark --audit=0 to pre-analyse Kunark
```

1. `prepare` prints the batches, the input tokens and the next step. Tell the owner the token
   figure before a big first run.
2. Spawn one **Haiku** subagent (`model: haiku`) per batch in
   `scripts/sources/cache/quest-review/todo/BATCHES.json`, several at once within the session's
   size guideline, with `scripts/sources/quest-review/READER.md` and that batch's files (prompt
   in QUEST_REVIEW.md, "The loop"). Wait for all of them.
3. `bash scripts/community/quest-review.sh compare`.
4. Spawn one **Sonnet** subagent (`model: sonnet`) per batch in
   `scripts/sources/cache/quest-review/judge/BATCHES.json` with `JUDGE.md`. None listed: skip.
5. `bash scripts/community/quest-review.sh finish` (collect, pack build, validate-data, the
   focused tests, the files to commit).
6. Commit by name with the data: `scripts/sources/quest-review/`,
   `docs/community/ai-usage/ledger.jsonl`, the three `quest*.json` pack files. Merge as usual.

## Flagged pages

- Malformed or missing output: the rules stand; the next `prepare` picks the page again. Retry
  once with `prepare --pages="<page>" --fresh` and one new reader, then leave it.
- A name rejected by validation: never hand-edit it in. Report it; it is a wiki fix or an owner override.

## Owner overrides and the log

- `bash scripts/community/quest-review.sh owner --page="<title>" --file=<json>` (shape in QUEST_REVIEW.md).
- Page moved: `owner --page="<title>" --keep` after checking it still holds.
- A log witness (`scripts/sources/cache/quest-review/witness/<pageid>.json`, from the later log
  export) goes to the judge; a reading resting on it is stored `by: "log"`.

## Report to the owner

- The counts line, retired pages, the audit's error rate, the patterns worth a parser rule.
- Every live override: page, reason, note, then its eqlwiki edit link on its own line ABOVE the
  `wikiFix` text. The owner's re-check list (owner or log overrides whose page moved).

## Never

- No model call from a script, no network, no wiki request.
- Never apply or hand-edit a stale override (another revision); never edit a review file by hand
  except an owner override the owner asked for.
- Never drop an owner or log override silently: list it for a re-check.
- Optional for a release: skipped, a changed page shows its rule-read version.
