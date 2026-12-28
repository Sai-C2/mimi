# Mimi M1 status

Updated 2026-12-28 20:30 UTC.

## State
Built and tested on a computer. It is online at <https://sai-c2.github.io/mimi/> (branch `gh-pages` of `Sai-C2/mimi`). **M1 is not complete:** nobody has run the iPhone checklist or listened to all the audio. All live files are identical to the build. All automatic checks pass on build `cddcc12d8a91`. Results and known limits: [docs/QA-REPORT.md](docs/QA-REPORT.md).

A copy of the repository with its history (`mimi-git-history.bundle`, open with `git clone`) and the finished site (`mimi-site.zip`) are in the project's shared files under `mimi/`.

## Latest changes
- 2026-12-28: the owner picked 波音リツ, an adult voice, "but a bit more enthusiastic". She now says every word, sentence and course dialogue of a woman, with a stretched melody. 猫使ビィ (`f2`) sounded like a small child, 猫使アル before her cracked inside vowels. In pair practice `f2` is 琴詠ニア. **The owner has not yet heard the livelier version in the app.**
- Open question to the owner: has the day 0 dialogue test begun? If not, its two high women's voices (`ta1`, `ta2`) should be replaced too. If it has, they stay until after day 15.
- 2026-12-28: before that, the 200 single-word clips were made slower. The owner still heard choppy words.
- 2026-12-28: the owner heard gravelly words after the first few, on the iPhone's own speaker. What the app handed over was clean, so sounds now play through an ordinary audio element instead of live Web Audio (`src/platform/audio.ts`, reasons in docs/DECISIONS.md). The owner says it is better, but some words were still choppy.
- 2026-12-28: every answer is marked by Mimi, also in the tests. Meanings are chosen among four, speaking cards are marked by a typed word, characters react, and the keyboard has the iPhone's letter layout.
- 2026-12-27: Mimi's own romaji keyboard with suggestions, and a switch back to the iPhone's keyboard.
- 2026-12-26: new bright voices for all sounds (VOICEVOX 0.27.0, chosen by the owner), sound effects, pictures and the 14-day path. Do not change the voices between the owner's day 0 tests and day 15.

## Next actions
1. Owner: listen to the sounds listed on the back of [IPHONE-CHECKLIST.md](IPHONE-CHECKLIST.md) before day 0.
2. Owner: run the checklist, starting with rows 1 to 4.
3. Owner: independent audit. Start with the QA report and [docs/TRACEABILITY.md](docs/TRACEABILITY.md).
4. Do not start the learner's pilot before the rows pass.
