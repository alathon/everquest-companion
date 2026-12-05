# Wiki usage ledger

Every request this project sends to eqlwiki.com, so it can be audited (owner, 2026-10-23: "i want to
audit and make sure we are not using it more than we need to"; "he doesn't care for what reason we
hit the EQLWiki, so i want to track it all"). Every request names the fork in its User-Agent:
`everquest-companion/0.1 (+https://github.com/kaltinril/everquest-companion)`.

## What writes here

- **Every script run** that talks to a wiki (`scrape-*`, `scrape-delta.mts`, `fetch-wiki-images.mts`,
  anything through `scripts/sources/wikiApi.ts` or `deltaApi.ts`): one line per run, appended at the
  run's end by `scripts/sources/wikiLedger.ts`, with the same summary printed to the console.
- **Ad-hoc reads** by people and agents: `npx tsx scripts/wiki-call.mts --reason "<why>" action=...`.
  Use it instead of curl or a browser fetch for any wiki read during development; it needs a reason.
- **By hand**, only for calls made before this existed (`backfilled: true`, `approx: true` where the
  time or size is estimated).

A run writes into the checkout it runs in. Commit the new lines on the run's work branch with the
run's data (DATA_REFRESH.md, step 5). `WIKI_LEDGER=<path>` writes elsewhere; `WIKI_LEDGER=off`
writes nothing; tests (a stubbed fetch, nothing sent) never write. Lines written elsewhere are
copied into this file on the work branch before it merges: a scratch ledger is lost with its
session (2026-12-05: 18 reads, the 2026-12-04 drop-database audit's 11 and a 2026-12-05 question's
7, were found only in a session scratch file and back-filled, `backfilled: true`, times exact).

The app's own requests cannot reach this file on a player's machine: they go to
`wiki-requests.jsonl` in that install's userData, one line a request, and the session's total is
logged at quit (`src/main/wikiUsage.ts`).

## The app's wiki touch points

Since 2026-10-26 the app reads the wiki only when the player clicks Copy (owner: "the app should not
be hitting the WIKI ever except (delta refresh before build, user clicks COPY on an item and it does
the lookup)"; `../requirements/wiki-traffic.md`). Pinned by `tests/wikiTraffic.test.mts`.

| Touch point | Trigger | Ledger feature |
| --- | --- | --- |
| `lookupItemOnCopy` (`src/main/itemLookup.ts`): search, then the page | Copy on a Gaps item row whose name no cache answers (`src/main/gapCopyLookup.ts`) | `item copy` |
| `lookupMobOnCopy` (`src/main/mobLookup.ts`): search, then the page | Copy on a Gaps mob row, the same way | `mob copy` |
| `readQuestPage` (`src/main/gapQuestLive.ts`): the quest page, at most one more read | Copy on a Gaps quest row | `quest copy` |
| `createWikiDrops` (`src/main/wikiDrops.ts`, client in `src/main/ipc/wikiDrops.ts`): GET `action=eqldrops&npc=<name>&limit=500`, the mob's name and its page title when different | Opening a mob page while the player's switch is on, Preferences → Loot to the wiki → "Show the wiki's drop numbers" (off by default); each name's answer cached a day in `wiki-drops-cache.json`, a failed one not asked again for 10 minutes; 1 s between requests | `wiki drops` |
| `createObsClient` (`src/main/dropObs/client.ts`): Bot-password login, `meta=userinfo`, a CSRF token, then `action=eozobservations` `operation=status` and `operation=submit` (POST) | The player's own switch, Settings → Game → "Send loot to the wiki's drop database" (off by default), and its Test sign-in button; the drain (`src/main/dropObs/drain.ts`) sends a backlog a batch at a time as each receipt books, a second between requests at least, never more than the wiki's `hourlyBatches` (120) in any hour (since 2026-12-05; one batch per 30 s before), every request with `maxlag=5`, backing off 1, 2, 4 ... minutes up to an hour, or the server's Retry-After when longer | `drop observations` |
| `createEditClient` (`src/main/wikiEdit/client.ts`): Bot-password login, `meta=userinfo` (rights), one page read (`prop=revisions|info` + a title search), a CSRF token, then `action=edit` (POST) | The Gaps details pane's "Publish to wiki": Sign in, the review read when the dialog opens signed in or after Review again, the edit only on the Publish click; a second between requests, no retry | `wiki publish` |

The one write is the drop-database submission (owner, 2026-11-23, `../requirements/drop-db-submit.md`):
the player's own corpse loot, sent only while the player's switch is on. Nothing else asks the wiki. Hover cards, the item dialog, the mob page, the con card and the loot
toast answer from the committed data and what a Copy cached. The Quests tab's Wiki guide shows the
committed quest cache, bundled at build (`scripts/vite/questGuidePlugin.ts`): no request. The engine's miss announcements are
answered from that local data or left unanswered. Images come from the bundle or the image cache;
a missing one shows the placeholder. The app asks no GitHub pack either: new item icons are pulled
at build time by the delta scrape (`scripts/fetch-wiki-images.mts`) and bundled. Links the player
clicks (Search wiki, Create page, a page link) open the system browser and are the player's visit,
not an app request. Ledgers from before 2026-10-26 also hold `item lookup`, `mob lookup` and
`images`, the automatic reads this replaced.

## A line

```json
{"at":"…","started":"…","script":"scrape-delta.mts","args":"--spell-titles","reason":"…",
 "requests":31,"retries":0,"errors":0,"bytes":2400000,"ms":15000,
 "hosts":{"eqlwiki.com":31},"byKind":{"query/recentchanges":{"n":3,"bytes":…},"query/revisions":{"n":28,"bytes":…}},
 "statuses":{"200":31}}
```

`requests` counts every attempt, retries included. `bytes` is the response bodies as received.

## The audit

`npx tsx scripts/wiki-usage.mts` prints the totals by script, by month and by kind of request.

## Before the ledger

Runs before 2026-10-23 are not in it. Their counts are in the commit messages of the data they
produced (`Delta scrape <date> (... pages)`, made on the retired local-data-refresh) and in DATA_REFRESH.md (the
2026-10-18 full scrape, the 2026-10-21 redirect list: 19 requests). The 2026-10-10 development
incident (~46 requests, WORKFLOW.md "TRAP") is backfilled as one approximate line.
