# Releasing a community build

How a build of EQ Legends Companion CE (Community Edition) goes from `main_community` to a download
link anyone can use, on the fork's own Releases page:
<https://github.com/kaltinril/everquest-companion/releases>. The script it describes is
`scripts/community/publish-release.sh`. The build, the version bump, the notes and the release all
come from `main_community`, the trunk (RULES.md, rule 1); changes to this procedure land there
through a work branch like any other.

## What a community release is

The `everquest-companion-ce-Setup-<version>.exe` installer that `main_community` produces, attached
to a GitHub Release on the fork. Versions are plain `0.1.N` since 0.1.55, which continues the old
`0.1.0-test.N` count and sorts above all of it (the core number is higher). Nothing about the build
changes for the release; its identity, which the retired `test-neutering` branch brought in, is
what makes it safe to hand to strangers:

- **It installs beside the original app, not over it.** Its own appId, product name, install
  folder and settings.
- **It updates itself from this fork's Releases page, and only from it** (since test.20).
  `electron-builder.yml` points the app's updater at a generic feed,
  `https://github.com/kaltinril/everquest-companion/releases/latest/download/`, so an install reads
  `test.yml` from the release marked Latest here, downloads the newer installer quietly and applies
  it when the app closes. Nothing points at the original repo, so the original app never replaces
  this one and a release here never reaches an original install. The updates are unsigned, which
  is the same trust a manual download from this page has: the fork's GitHub account and HTTPS.
- **Telemetry and feedback are off.** Both addresses are compiled in empty, so nothing is sent to
  the original author's servers or anywhere else.
- **It is not code-signed yet.** The pipeline signs as soon as the owner adds six secrets
  ("Code signing", below); until then the browser warns that the file "isn't commonly downloaded"
  (Edge: **...**, **Keep**, then **Keep anyway**), and Windows SmartScreen says "Windows protected
  your PC" on first run; the player clicks **More info**, then **Run anyway**. The release body says
  so and links the player guide [docs/INSTALL.md](../INSTALL.md) (written by `publish-release.sh`,
  so every release carries it; the README's install step links it too).

The licences permit this (see [licenses/LICENSING.md](../../licenses/LICENSING.md)): the fork's own work is MIT, and the original code's
FSL-1.1-MIT allows redistribution for any purpose other than a competing commercial product.

## The name changed; the ids did not

Players see **EQ Legends Companion CE**: the title bar, tray, Start menu, Apps list and installer
file. These keep the word "test" for good, because every install in players' hands is matched on
them (the reasons are in `plans/BASICALLY_DONE/2026-11-19-own-project.md`, Part 2):

- `appId` `com.kaltinril.everquest-companion.test`, and no `nsis.guid`
- `executableName` `EQ Legends Companion TEST`, so the exe and uninstaller keep their file names
- the package name `everquest-companion-test`: the install folder and the updater cache
- the settings folder `%APPDATA%\everquest-companion-test` (`PROD_DIR_NAME`)
- `channel: test`, so the update file is `test.yml` on every release

`tests/communityIdentity.test.mts` pins them. `publish-release.sh` runs
`scripts/community/check-release-identity.mts` on the build it is about to publish and stops if
`test.yml`, the exe name or the updater settings inside `win-unpacked` are wrong.

## Why the tag is `community-<version>`

A GitHub Release always creates a tag. `.github/workflows/build.yml` runs its `release` job on
any `v*` tag. That job is the original repo's release path: it expects the original app's file
names (`latest.yml`, `everquest-companion-Setup-<version>.exe`), which this repo's
`electron-builder.yml` never produces, so a `v0.1.N` tag here would publish nothing: the
job fails, at the latest when it looks for those files after the build. `community-0.1.N`
matches only `community-release.yml`, the workflow that builds this project's releases (Procedure,
below).

## Procedure

**Two gates come first** (owner, 2026-10-22: "i never told you to release something, we should
ALWAYS do a delta scrape before a release"): a release is cut only on the owner's explicit word to
release, and only after a delta scrape has brought the data up to today's wiki. test.31 went out
without either. Say "GitHub release" for this and "local build" for anything that stays on the
owner's PC; ask "Publish GitHub release 0.1.N now?" and wait (owner: "be specific about releases
going forward ... say github release").

**The GitHub pack compare AND the delta, every release** (owner, 2026-10-25: "wiki github pack
from eoz and delta scrape should always run before a release"; "should run when i ask"): first
`npx tsx scripts/eoz-compare.mts`, then the delta with `--titles-from-compare` (DATA_REFRESH.md;
it also reads the wiki pages the compare found our scrape never listed; the first run after
2026-10-29 adds `--all-pages`), both on every release, then
the compare once more over the refreshed data with `--release`, which exits 1 while anything is
behind. No age of the pack
stands in for the delta (the 2026-10-23 five-hour rule is withdrawn). The same pair runs whenever
the owner asks for a delta or a data refresh, with no condition attached.

**The two tradeskill guides, every release, after the delta** (owner, 2026-11-20: "as part of the
delta refresh we do from the wiki every time we release can we do a fresh pull from the google
sheets"): `npx tsx scripts/community/guides-pull.mts` in a work tree off `main_community`, once the
delta has merged (DATA_REFRESH.md, "The two tradeskill guides").

- "Byte for byte the last good copy": nothing to commit.
- "Written": read the diff, commit `scripts/sources/cache/guides` and
  `src/main/data/tradeskillGuides.json`, merge before the version bump.
- "REFUSED" (exit 1): nothing was written; the release ships the last good copy. A `[change]`
  refusal (a tab gone or new, over 10% of a tab's rows lost, over 30% changed) is taken with
  `--accept` once the owner has read the diff. A `[response]`, `[content]` or `[layout]` refusal is
  never taken by a flag: report it to the owner.

Since 2026-10-08 a release is built and published by GitHub Actions
(`.github/workflows/community-release.yml`) when a `community-<version>` tag is pushed, as the
creator's releases are by `build.yml` on a `v*` tag. Nothing is built on the owner's machine. The
step-by-step checklist is the `community-release` skill (`.claude/skills/community-release/SKILL.md`).

**Pushing branches never releases anything** (owner, 2026-10-08: branches go up between
releases without starting a version). Only the `community-*` tag starts `community-release.yml`;
`build.yml` builds on a push to `main` (a CI check that publishes nothing) and releases only on a
`v*` tag, which the fork never pushes. Pushing `main_community` starts no workflow at all, so it is
pushed whenever the work is done and tested, and a release is only ever the deliberate tag in
step 4.

1. **Prepare** as for any tester build: read the previous build's notes commit (`Community build
   0.1.N:`, or `Test build 0.1.0-test.N:` before 0.1.55) and check no finished work branch is left
   unmerged. **Then start the gate, before the notes and the bump** (owner, 2026-12-15: "as long as
   it doesn't miss something"): once the trunk holds the release's last merge other than the bump
   (the delta and its quest review, the guides pull, the developer's route), run
   `bash scripts/community/release-gate.sh` on `main_community` in the background (RULES.md rule
   11; `agent/WORKFLOW.md`, Gate). It runs every part of the full suite at once: typecheck then
   lint; `known-reds.sh` (the unit suite with only the known reds allowed; the list is empty since
   2026-11-27, so the suite must be green) then `cargo test --workspace` when an engine input
   changed since the previous `community-*` tag; and the whole e2e suite (`npm run test:e2e`). It
   costs the e2e wall, about 8 minutes warm (461 s on 2026-12-14 after the speed-up; one cold engine
   build adds about 3), not the 25 the parts took one after another, and it stamps the tree it ran on
   (`<git common dir>/eqc-release-gate/<tree>.txt`).

   While it runs, bump `package.json` (and `package-lock.json`'s two version lines) to the next
   plain `0.1.N` and write the notes as a commit titled `Community build 0.1.N: <one line>` on a
   work branch off `main_community`, with a `NEW IN 0.1.N` section (they become the release notes,
   so they are written for players, and hold only what changed since the previous version plus the
   known issues: the cumulative list, the release body's `WHAT THIS BUILD ADDS` section, lives
   once, on the test.20 release, and every later release links to it). Then regenerate the in-app
   What's new list on the same branch, `node scripts/community/community-release-notes.mjs`, and
   commit `src/shared/communityReleaseNotes.ts` (the unit suite fails without it). Merge the branch
   into `main_community` and run `bash scripts/community/release-gate.sh` again, in the background.
   This second run is **the carry**: if the first gate is still running it waits for it (and stops,
   pointing at `--rerun`, if that gate ends red), then takes
   its green stamp for the bumped tree when every change since is the version (every changed line a
   `"version"` line, the files otherwise equal as JSON, the same length: 0.1.99 to 0.1.100 runs the
   full gate), the What's new notes or docs (`scripts/community/release-carry.mts` decides from the
   changed lines; `tests/releaseCarry.test.mts` pins the rules). On the bumped tree it still runs
   typecheck, lint, the WHOLE unit suite and every e2e spec that reaches a version or notes surface
   (the nav's version chip and notes door, What's new, Preferences > Updates, the nav drawer the
   version line sits in: 9 of 110 specs on 2026-12-15, 100 s of spec time in that day's gate, so the
   carry costs about the unit suite's 1.5 to 2 minutes); cargo and the other specs
   carry, and the stamp says `mode=carry`, `carry_of=<tree>`. Any other change since the green
   gate runs the full gate instead, and the script names the file that stopped the carry. The tag
   step only reads the stamp (`--status`).

   After a red, fix on a work branch, merge, and run `--rerun`: typecheck, lint and unit run again
   (a failing unit test runs again alone first); cargo only if it was red or an engine input
   changed; e2e only the red specs and the specs whose own e2e files changed when the fix touched
   nothing but test files (the bump and the notes count as docs there, and add the version
   specs), else every spec. `--plan` prints what would run, the carry included.
2. **The owner says to release.** A release is public the moment it exists and may be mirrored or
   indexed, so this is always the owner's word. Once promoted (step 7) it reaches every install from
   test.20 on within hours.
3. **Push** `main_community` to `origin`.
4. **Tag and push the tag:** `git tag community-<version> main_community` and
   `git push origin community-<version>`.
5. **The workflow** checks the tag names the `package.json` version; runs typecheck, lint and the
   unit suite (only the known reds in `scripts/community/known-reds.txt` may fail, by name; none
   are listed since 2026-11-27); builds
   the engine and the installer on a clean Windows runner (signed, and every signature checked,
   once the six `AZURE_*` secrets exist; unsigned until then, "Code signing" below); then runs
   `scripts/community/publish-release.sh --publish`, which checks the installer, its `test.yml` and
   `.blockmap`, the identity above, the asar (every runtime dependency `package.json` declares, and
   `node_modules/conf`), that the tagged commit is on `origin/main_community` and contains the
   version's notes commit, and that the tag has no release yet, then creates the release, **not
   marked Latest**, with the installer, `test.yml`, the blockmap, the previous release's blockmap
   (under the `-ce-` name the updater asks for, copied once from the `-test-` one for the first CE
   release) and `SHA256SUMS.txt`. Its last job runs `scripts/community/verify-release.sh --tag
   community-<version>` (also runnable by hand on a staged release): it downloads the release as
   GitHub serves it and stops unless it carries exactly those five assets, `SHA256SUMS.txt` matches
   the installer, `test.yml`'s version, sha512 and size match the installer, and the release marked
   Latest is still the previous one.
   The npm and cargo caches it restores are saved on `main_community` by
   `.github/workflows/community-cache-seed.yml` (twice a week and by hand): a tag run cannot read a
   cache another tag saved. After a change to `package-lock.json`, `engine/Cargo.lock` or
   `engine/rust-toolchain.toml`, run it once before the release
   (`gh workflow run community-cache-seed.yml --repo kaltinril/everquest-companion --ref main_community`),
   or that release's `npm ci` starts cold.
6. **Try it before anyone gets it.** The feed still serves the previous release (the workflow's
   verify job checks it; `gh release view --repo kaltinril/everquest-companion` with no tag prints the
   previous tag).
   On a test install (never the owner's own), point `resources\app-update.yml`'s `url` at
   `https://github.com/kaltinril/everquest-companion/releases/download/community-<version>/` and
   let the real updater take it.
7. **Promote, on the owner's word:**
   `gh release edit community-<version> --repo kaltinril/everquest-companion --latest`. This is the
   step that reaches players, within hours, and it has no undo: `allowDowngrade` is off, so from
   here a fault is fixed by the next version.
8. **Share** <https://github.com/kaltinril/everquest-companion/releases/latest>, which follows the
   release marked Latest.

**Fallback, when Actions is unavailable:** `npm run dist` in this clone (never a junctioned
worktree, RULES.md rule 16), then `scripts/community/publish-release.sh` as a dry run and again
with `--publish`, then steps 6 and 7. Same checks, same assets.

A release with a mistake is corrected by publishing the next 0.1.N, not by replacing an asset
someone may already have downloaded. A staged release nobody was offered can simply be left
unpromoted. Deleting a release is the owner's call.

## Code signing

**Wanted since 2026-12-05** (owner: "i dont' care about putting it on the store, i just want it
signed"), through Azure Artifact Signing, Basic tier, US$9.99 a month, under the owner's legal name
as an individual. The research, prices and what players see are in
[plans/2026-12-05-code-signing.md](plans/2026-12-05-code-signing.md). It was shelved from
2026-10-07 for the cost.

**The pipeline is ready and switched by the secrets** (since 2026-12-05). Until the six
secrets below exist, `community-release.yml` builds the same unsigned installer as before. Once they
exist, every release:

- installs Microsoft's `ArtifactSigning` PowerShell module (pinned, its signature checked), and
  `scripts/azure-sign.cjs` signs every file electron-builder hands it: the installer, the
  uninstaller, the app exe, `engined.exe`, `elevate.exe`, Electron's DLLs and koffi's `.node`, each
  once, SHA256, timestamped (`electron-builder.yml` `win`);
- then `scripts/community/verify-signatures.ps1` opens the installer as shipped and stops the
  release, before anything is published, unless every one of those is Valid, timestamped and
  signed by one subject (printed in the log);
- stops at once if only some of the six secrets are set, naming the missing ones.

Phase 1 adds no `publisherName`, so the updater keeps today's check (the sha512 in `test.yml` over
HTTPS): installs from before signing take the signed releases normally, and signing can stop later
without stranding anyone. Phase 2 (the updater also checks the signature) waits for the owner's
word. A local `npm run dist` never signs.

### The owner's checklist (only the owner can do these)

About 1.5 to 2 hours, plus the wait for the identity check. Billing starts at step 3 and a month is
charged in full whatever day it starts.

1. **Azure subscription with an individual billing account.** Sign in to <https://portal.azure.com>
   with your personal Microsoft account and create a **pay-as-you-go** subscription (free, trial
   and sponsored ones are refused). In **Cost Management + Billing**, open the billing account and
   check its **Account type is Individual**, and that its legal name and sold-to address match your
   photo ID exactly: the identity check copies them from there and they cannot be edited in the form.
2. **Register the provider.** **Subscriptions** > your subscription > **Settings** > **Resource
   providers** > `Microsoft.CodeSigning` > **Register**.
3. **Create the Artifact Signing account.** Search **Artifact Signing Accounts** > **Create**: your
   subscription, a new resource group, a globally unique name (3 to 24 letters and digits, starting
   with a letter), a US region (for example **West US 2**), **Pricing: Basic**. Note the region's
   endpoint from the quickstart's table (West US 2 is `https://wus2.codesigning.azure.net`, East
   US `https://eus.codesigning.azure.net`).
4. **Give yourself the Identity Verifier role.** On the account: **Access control (IAM)** > **Add**
   > **Add role assignment** > **Artifact Signing Identity Verifier** > assign to your own user. (The
   **New identity** button stays grey without it.)
5. **The identity check.** On the account: **Identity validations** > change **Organization** to
   **Individual** > **New identity** > **Public** > pick the billing account; check the
   **Certificate subject preview** (your name, city, state, country; email and street are not
   included) > **Create**. When the status turns **Action Required**, click your name, follow
   "Please complete your verification here", sign in with the same email, and go through AU10TIX
   (email PIN, phone number, photo ID and a live selfie on the phone), then add the Verified ID to
   Microsoft Authenticator and **Share** it. The portal shows **Completed** a few minutes after
   "Verification Successful". A proof of address (a utility bill or bank statement from the last 3
   months) may be asked for. If it fails, delete the request and start a new one.
6. **The certificate profile.** On the account: **Certificate profiles** > **Create** > **Public
   Trust**: a name (5 to 100 letters and digits), **Verified CN and O** = your completed
   validation, leave **Include street address** and **Include postal code** unticked > **Create**.
   Copy the **Certificate Subject Preview** text for the helper (it is what the release log will
   print; it is your public name on every file, so it goes nowhere else).
7. **The CI login.** **Microsoft Entra ID** > **App registrations** > **New registration** (any
   name, for example `eqc-release-signing`, single tenant) > **Register**. From its **Overview** copy
   the **Application (client) ID** and the **Directory (tenant) ID**. **Certificates & secrets** >
   **New client secret** (choose the longest expiry offered) > copy the **Value** at once (it is
   shown once) and **put the expiry date in your calendar**, a week early: when it lapses, every
   release fails at signing until a new secret replaces it.
8. **Let that login sign.** On the Artifact Signing account: **Access control (IAM)** > **Add** >
   **Add role assignment** > **Artifact Signing Certificate Profile Signer** > **Members** > **User,
   group, or service principal** > select the app registration by name > **Review + assign**.
9. **The six GitHub secrets.** <https://github.com/kaltinril/everquest-companion/settings/secrets/actions>
   > **New repository secret**, once for each (names exactly as written):

   | Secret | Value |
   |---|---|
   | `AZURE_TENANT_ID` | Directory (tenant) ID (step 7) |
   | `AZURE_CLIENT_ID` | Application (client) ID (step 7) |
   | `AZURE_CLIENT_SECRET` | the client secret's Value (step 7) |
   | `AZURE_SIGNING_ENDPOINT` | the region's endpoint (step 3), for example `https://wus2.codesigning.azure.net` |
   | `AZURE_SIGNING_ACCOUNT` | the Artifact Signing account name (step 3) |
   | `AZURE_SIGNING_PROFILE` | the certificate profile name (step 6) |

10. Tell the helper it is done, and say "release" when you want the first signed one.

### What a helper does next

1. **Before the first signed release**, on a work branch: the sentences that say the installer is
   not code-signed (`publish-release.sh`'s release body, `README.md`'s install step and update note,
   `docs/INSTALL.md`'s "Why the warnings?") become "signed, and Windows may still warn while the
   new signature builds reputation"; this section's "not code-signed yet" goes too.
2. **A test release, not marked Latest**, on the owner's word to release (the Procedure above; the
   workflow never marks a release Latest). In its run log: the build step prints "Code signing: on",
   azure-sign prints one "signed" line per file, and "Check the signatures" prints every file Valid
   with one signer, the owner's subject from step 6.
3. **Checks on it, before promoting:** download the installer from the release page in a browser
   and run `pwsh -NoProfile -File scripts/community/verify-signatures.ps1 -Installer <the download>`
   (OK, the owner's subject); the owner checks Properties > **Digital Signatures** on the download,
   and that SmartScreen's box names him instead of "Unknown publisher"; on a test install of the
   previous release (never the owner's own), point `app-update.yml` at the new release (step 6 of
   the Procedure) and let the updater take it: unsigned to signed must update normally.
4. **Promote** on the owner's word (step 7 of the Procedure). From then on every release signs; the
   SmartScreen box fades as reputation builds over weeks.
5. **If a signed release fails at signing**: "N of 6 secrets" names what to add; an authentication or
   permission error from the signing client is the client secret expired or the Signer role
   missing (steps 7 and 8); a
   ".NET 10 runtime" message means the runner image changed (add `actions/setup-dotnet`, pinned);
   "not validly signed ... UnknownError" from the check means the runner did not trust the chain.

**Turning it off:** delete the six secrets; the next release ships unsigned and installs keep
updating (no `publisherName`). Then delete the Artifact Signing account in Azure (billing stops at
the end of the month in progress). Files already signed stay valid (timestamped).

## Not done, and why

- **The Microsoft Store**, which signs for free, was suggested while signing was shelved; the plan
  is [MS-STORE.md](MS-STORE.md), parked: it signs only the Store's MSIX, never this installer, and the owner
  wants the installer signed (2026-12-05). Free signing services (SignPath Foundation) require an
  OSI licence, which the original code's FSL is not (until it converts in 2028).
- **Auto-update: on since test.20**, without signing. What it took: the generic `publish` block
  above, `publisherName` dropped from the TEST build (with it every unsigned update is rejected),
  the `TEST_BUILD` early-out in `src/main/updater.ts` removed, and the publish script uploading
  `test.yml` and the installer's `.blockmap` with every release, and the test package renamed
  `everquest-companion-test` so it has its own install folder and updater cache (a one-click
  install is named after the package; before test.20 both apps shared one folder). A release reaches
  installs only once it is marked Latest (step 7), and an install older than test.20 never updates: those players
  download once by hand. Each release also carries the previous release's `.blockmap`, so an
  install one version behind downloads only what changed; one further behind gets the whole
  installer.
- **Moving over from older installs (since test.20)**, all checked on the owner's machine:
  - *An older TEST build* (test.19 and before) lived in `%LOCALAPPDATA%\Programs\everquest-companion`,
    the original app's folder. test.20's installer (`build/installer.nsh`, `eqLeaveSharedFolder`) moves it to
    `everquest-companion-test`; settings are untouched.
  - *Both apps installed*: the original app's files in the shared folder are left alone; only the
    TEST exes are removed. The TEST settings are kept and win, since they already exist. An
    original app that an earlier TEST install had overwritten needs one reinstall from the
    original repo's Releases page.
  - *Only the original app*: on first launch this build copies the original app's settings,
    learned messages, resist history, item cache, installed sound packs, the player's own imported
    sounds (`my-sounds`) and UI choices (`userDataSeed.ts` `SEED_ENTRIES`); the original app is
    never changed. An install seeded by an earlier build gets the imported sounds on its next
    launch, once.
- **The front page** is the root `README.md` on `main_community`, the default branch since
  2026-10-09. Until 2026-11-19 it was `.github/README.md`, shown by GitHub in place of the original
  app's README at the root; that copy is removed and the root page is the project's own, so there
  is one front page.
