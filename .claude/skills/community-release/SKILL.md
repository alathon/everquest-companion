---
name: community-release
description: Cut and publish a community build of EQ Legends Companion to the fork's GitHub Releases page (kaltinril/everquest-companion). Use when the owner asks to release, publish, ship, cut a build, make a new version, or tag a community build.
---

# Release a community build

The release is built and published by GitHub Actions (`.github/workflows/community-release.yml`)
when a `community-<version>` tag is pushed on a `main_community` commit. Nothing is built on the
owner's machine. `docs/community/RELEASING.md` is the full procedure and the reasons; this is the
checklist. The script publishes the release NOT marked Latest; every install from test.20 on
updates itself from the release marked Latest, so promoting it (step 4) reaches players within
hours and has no undo. Only publish or promote what the owner has asked for.

Players see **EQ Legends Companion CE (Community Edition)**, versions are plain `0.1.N` since 0.1.55,
and the installer is `everquest-companion-ce-Setup-<version>.exe`. The appId, exe name, package
name, folders and `test.yml` keep the word "test" for good (RELEASING.md, "The name changed; the
ids did not"). Never tidy them.

## 0. Two gates before anything (owner, 2026-10-22, after test.31 went out without either)

1. **Only on the owner's explicit word to make a GITHUB RELEASE.** "build it", "run it", "load it"
   or a yes to a question about something else is not it. Always say "GitHub release" for this
   (public, every tester's install updates) and "local build" for anything that stays on the
   owner's PC (owner, 2026-10-22: "be specific about releases going forward ... say github
   release"). Ask in one line: "Publish GitHub release 0.1.N now (public, staged until you
   promote it)?" and wait. Promoting it is a second, separate word from the owner (step 4).
2. **The GitHub pack compare and a delta scrape first, always, both** (owner, 2026-10-25).
   Since 2026-11-08: `bash scripts/community/wiki-delta.sh` from the main clone does all of this
   step, merged (the `wiki-delta` skill). By hand it is
   `npx tsx scripts/eoz-compare.mts`, then the delta with `--titles-from-compare` (it also reads the
   pages the compare found our scrape never listed; the first run after 2026-10-29 adds `--all-pages`;
   `docs/community/agent/DATA_REFRESH.md`; the
   data committed on a work branch off `main_community`, gated and merged), then `npx tsx scripts/eoz-compare.mts
   --release` (exits 1 while anything is behind). No pack age stands in for the delta.
   **Once a day is enough** (owner, 2026-11-29: "we don't need to scrape the wiki and all that twice
   in one day"): when a delta (`Delta scrape <date>` on `main_community`) already ran the same day,
   the release skips this step and the guides pull. A release ships the wiki as it stands today,
   owner's and testers' edits included.
   Then the quest review of the delta's new and changed quest pages (the `quest-review` skill, a
   work branch, merged before the tag; owner, 2026-12-05: it runs after every delta). A same-day
   delta's review counts. Only if it cannot run does the release ship without it: a changed page
   then shows its rule-read version.
3. **The two tradeskill guides, after the delta has merged** (owner, 2026-11-20: "as part of the
   delta refresh we do from the wiki every time we release can we do a fresh pull from the google
   sheets"). `npx tsx scripts/community/guides-pull.mts` in a work tree off `main_community`
   (`docs/community/agent/DATA_REFRESH.md`, "The two tradeskill guides"; the `wiki-delta` skill's
   "After" has the three outcomes). A refused pull does not stop the release: it ships the last
   good copy, and the owner is told what was refused.
4. **The Leveling guide's Developer's route, from the owner's own log** (owner, 2026-11-29: "the
   developers route needs to be updated when we release to match my "my log" since I am the
   developer"). Regenerate `src/renderer/src/data/levelingDevRoute.json` with
   `scripts/community/dev-route.mts` in a work tree off `main_community` (the command, the parity
   build it needs and the archives to skip are in `docs/community/agent/BRANCH_NOTES.md`, "The
   developer's route is GENERATED"): the owner's main character's archives oldest first, then its
   live log, read-only. Never hand-edit rows. Check that the file's `about` span ends today and
   that its rows match the owner's "My log" for the same character, commit, merge. A failed run does
   not stop the release: it ships the last file, and the owner is told.

## 1. Before the tag

1. **Read the previous build's notes** (`git log -E --grep="^(Community|Test) build " -2 main_community`):
   they are the release notes players read and the list of what testers caught last time.
2. **No finished work is left unmerged.** `git worktree list`, and the unmerged branches that are
   not retired (a retired one carries `RETIRED.md`; RULES.md rule 9):
   `for b in $(git branch --no-merged main_community --format='%(refname:short)'); do git cat-file -e "$b:RETIRED.md" 2>/dev/null || echo "$b"; done`.
   A finished, gated work branch that is not in yet is merged first, or the owner is told why not.
3. **Start the gate now, in the background, before the notes and the bump** (owner, 2026-12-15:
   "as long as it doesn't miss something"; RULES.md rule 11): once the trunk holds the release's
   last merge other than the bump (the delta and its quest review, the guides, the developer's
   route), `bash scripts/community/release-gate.sh` on `main_community` (Node 24 first on PATH, /c/
   form). It runs typecheck then lint, `known-reds.sh` then `cargo test --workspace` (only when an
   engine input changed since the previous `community-*` tag), and the whole e2e suite, all at
   once: about the e2e wall (about 8 minutes warm: 461 s on 2026-12-14), stamped by tree.
4. **While it runs, bump and write the notes on a work branch** off `main_community`, in a temporary worktree
   (`git worktree add -b release-0.1.N .claude/worktrees/release-0.1.N main_community`):
   `package.json` version to the next plain `0.1.N` (0.1.55 follows 0.1.0-test.54; `package-lock.json`'s
   two version lines too, and nothing else in either file), and one commit
   titled with the NEW version, `Community build 0.1.<N>: <one line>` (the script looks for the
   `package.json` version), whose body is the player-facing notes under a `NEW IN 0.1.<N>` label:
   ONLY what changed since the previous version, then the known issues; short. Never repeat the
   cumulative "what this build adds" list: test.20, the first release, carries it, and the script
   links to it from every later release (it stops if the heading reappears). The script takes the
   NEWEST notes commit for the version, so a correction is a new empty commit (`--allow-empty`),
   never an amend of a pushed one.
   Then, on the same branch, `node scripts/community/community-release-notes.mjs` and commit
   `src/shared/communityReleaseNotes.ts` as `What's new: 0.1.<N>` (the in-app list is generated
   from the notes commit; `tests/communityReleaseNotes.test.mts` fails without it). A correction
   to the notes means regenerating again.
5. **Merge the work branch into `main_community`** from the main tree (`git merge --no-ff --no-edit`),
   then remove the worktree and the branch (RULES.md rule 18).
6. **The carry: run `bash scripts/community/release-gate.sh` again**, in the background, as soon as
   the bump is merged. It waits for step 3's gate if that is still running (and stops, pointing at
   `--rerun`, if it ends red), then carries its green result to the bumped tree when every change
   since is the version, the What's new notes or docs (proved from the changed lines by
   `scripts/community/release-carry.mts`; a version that changes length, 0.1.99 to 0.1.100, does not
   carry). The carry still runs typecheck, lint, the WHOLE unit suite (it reads the notes) and the
   e2e specs that show the version or the notes (9 of 110: whats-new, overview, nav-rail,
   auto-update-switch, text-size and the others the script finds), about 2 minutes; the stamp says
   `mode=carry`. Anything else changed since the green gate runs the full gate, and the script
   names the file. `--plan` prints which it will be; `--status` reads the stamp.
   On a red: fix on a work branch, merge, then `--rerun` (typecheck, lint, unit again; cargo only
   if it was red or an engine input changed; e2e only the red specs plus the specs whose e2e files
   changed when the fix touched only test files, the bump and the notes counting as docs and adding
   the version specs, else every spec). Never re-run the whole gate by hand after a test-only fix.
   The workflow runs typecheck, lint and unit again in CI.
7. **Push** `main_community` to `origin` (never `upstream`).

## 2. The tag

```
v=$(node -p "require('./package.json').version")
git tag "community-$v" main_community
git push origin "community-$v"
```

The tag must be exactly `community-<package.json version>`; the workflow stops otherwise. Never a
`v*` tag: that starts the creator's release job in `build.yml`.

## 3. Watch it

```
gh run list --repo kaltinril/everquest-companion --workflow community-release.yml --limit 1
gh run watch <id> --repo kaltinril/everquest-companion --exit-status
gh release view "community-$v" --repo kaltinril/everquest-companion
```

About 6 to 8 minutes since 2026-12-14: the checks (Typecheck and lint; Unit tests) are their own jobs
beside the build, and the release job's "Wait for the checks" step publishes nothing unless both
succeeded (12 minutes on run 49392581885 when they ran first, in a row).
The last job, "Verify the published release" (`scripts/community/verify-release.sh`), downloads the
release as GitHub serves it and checks it: exactly the five assets (installer, `test.yml`, the
installer's `.blockmap`, `SHA256SUMS.txt`, the previous release's `.blockmap` under its `-ce-` name),
`SHA256SUMS.txt` against the installer, `test.yml`'s version, sha512 and size against the installer,
not a draft or prerelease, and NOT marked Latest, with Latest still the previous release. Do not
download or check the assets by hand: `gh run watch --exit-status` exiting 0 is the check. On a red,
read that job's log (`gh run view <id> --log-failed`); the release exists but no install has it
(section 5, "After publishing, before promoting").

## 4. Try it, then promote on the owner's word

On a test install (never the owner's own), point `resources\app-update.yml`'s `url` at
`https://github.com/kaltinril/everquest-companion/releases/download/community-$v/` and let the real
updater take it. Tell the owner the result and ask in one line: "Promote GitHub release 0.1.N to
Latest now (every install updates, no way back)?" A release request alone is not this word. On a
yes:

```
gh release edit "community-$v" --repo kaltinril/everquest-companion --latest
```

## 5. If it fails

- **Before "Publish the release":** nothing is public. Fix on a work branch, merge, push, then
  move the tag only if it was never published: `git push origin :refs/tags/community-$v`,
  `git tag -d community-$v`, tag again, push again.
- **After publishing, before promoting:** no install has it. Leave it unpromoted and fix it in the
  next version.
- **After promoting:** a mistake is fixed by the next version (`0.1.N+1`), never by replacing an
  asset someone may have downloaded. Deleting a release is the owner's call.
- **`known-reds.sh` stops:** a new failing test is a real regression; a known red that now passes
  means `scripts/community/known-reds.txt` should shrink (a work branch off `main_community`).

## 6. After

Tell the owner the release URL (`https://github.com/kaltinril/everquest-companion/releases/latest`
once promoted) and the run URL. Update the release memory.

**Clean up the build and test data** (owner, 2026-11-27: "delete only on a release ... that's when
you clean up the test data"). Once the release is out, in the main clone:

1. `cd engine && nice -n 10 cargo clean --profile dev`: the debug `cargo test` builds (56 GB on
   2026-11-27). The delta gate's persistent engine target, `.claude/worktrees/.gate-engine-target`,
   gets the same: `CARGO_TARGET_DIR=<that folder> cargo clean --profile dev` (its release build stays,
   so the next delta gate's engine build is incremental). The release `engined.exe` the dev app runs stays; the next `cargo test` rebuilds
   debug in about 2.5 minutes of compile from the shared build cache (the optimised test profile, 2026-12-14; WORKFLOW.md Environment).
2. Delete `tests/e2e/artifacts/*` older than the release's own gate run.
3. List `.claude/worktrees/*` folders that `git worktree list` does not register, and any
   registered worktree whose branch is merged into `main_community`, with their sizes. Delete only
   what this session made, or what the owner confirms; another session may still be using a
   worktree. Unlink a `node_modules` junction before removing its worktree (WORKFLOW.md).
4. Tell the owner how much space was freed.

## Fallback: publish from the owner's machine

`npm run dist` in the main clone (never a junctioned worktree), then
`bash scripts/community/publish-release.sh` (dry run) and `--publish`, then step 4. Same checks,
same assets; use it only when Actions is unavailable.
