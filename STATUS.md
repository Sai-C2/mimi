# Mimi M1 status

Updated 2026-12-28 15:32 UTC.

## State
Built and tested on a computer. It is online at <https://sai-c2.github.io/mimi/> (branch `gh-pages` of `Sai-C2/mimi`). **M1 is not complete:** nobody has run the iPhone checklist or listened to the audio. All 1002 live files are identical to the build. All automatic checks pass on build `26579054e1ee`. Results and known limits: [docs/QA-REPORT.md](docs/QA-REPORT.md).

A copy of the repository with its history (`mimi-git-history.bundle`, open with `git clone`) and the finished site (`mimi-site.zip`) are in the project's shared files under `mimi/`.

## Latest changes
- 2026-12-28: every answer is marked by Mimi, also in the tests. Meanings are chosen among four, speaking cards are marked by a typed word, characters react, and the keyboard has the iPhone's letter layout.
- 2026-12-27: Mimi's own romaji keyboard with suggestions, and a switch back to the iPhone's keyboard.
- 2026-12-26: new bright voices for all sounds (VOICEVOX 0.27.0, chosen by the owner), sound effects, pictures and the 14-day path. Do not change the voices between the owner's day 0 tests and day 15.

## Next actions
1. Owner: listen to the sounds listed on the back of [IPHONE-CHECKLIST.md](IPHONE-CHECKLIST.md) before day 0.
2. Owner: run the checklist, starting with rows 1 to 4.
3. Owner: independent audit. Start with the QA report and [docs/TRACEABILITY.md](docs/TRACEABILITY.md).
4. Do not start the learner's pilot before the rows pass.
