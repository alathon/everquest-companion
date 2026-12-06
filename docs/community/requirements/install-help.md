# install-help: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-05 | owner | Help for the warnings a player meets while installing ("lots of different issues"), after walking a player through installing 0.1.64: the browser's "isn't commonly downloaded" warning (Edge: **...**, **Keep**, then **Keep anyway**), the download left under a temporary `Unconfirmed <number>.crdownload` name until it is kept (F5 refreshes the folder), and Windows SmartScreen's "Windows protected your PC" (**More info**, **Run anyway**). Why it happens: the installer is not code-signed; signing is being looked into. A friendly guide with screenshots, linked from the README and from every release's notes. | built (branch `install-help-1205`): `docs/INSTALL.md` with four screenshots in `docs/screenshots/install/` (the installer one cropped to its window); README links it under the download button, in the top links and in "Download and first run" step 2; `scripts/community/publish-release.sh` writes the Edge and SmartScreen steps and the guide's link into every release body from the next release on. No screenshot of "Windows protected your PC" (it did not show on the owner's machine). Chrome gets one line from Google's help, not a screenshot |
