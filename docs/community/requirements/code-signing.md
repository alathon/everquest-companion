# code-signing: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-05 | owner | "kick off an agent to look into the costs and process to get us signed", after players met SmartScreen's "Windows protected your PC" on the unsigned installer. | done: [plans/2026-12-05-code-signing.md](../plans/2026-12-05-code-signing.md) (Azure Artifact Signing Basic, US$9.99 a month, recommended) |
| 2026-12-05 | owner | "i dont' care about putting it on the store, i just want it signed", told that an individual's certificate shows the legal name, city, state and country, costs US$9.99 a month, and that the warning fades only as reputation builds. The GitHub installer signed, not a Store build. | pipeline ready (branch `signing-ready-1205`): the release signs once the six `AZURE_*` secrets exist and checks every signature before publishing; unsigned until then. Waiting on the owner's Azure setup ([RELEASING.md](../RELEASING.md), "Code signing", the owner's checklist) |
| 2026-12-05 | plan default | Phase 1 signs without `publisherName`: the updater keeps today's check (sha512 over HTTPS), installs from before signing update normally, and signing can stop later without stranding installs. Phase 2 (the updater also checks the signature) only on the owner's word. | built with the pipeline; phase 2 not started |
