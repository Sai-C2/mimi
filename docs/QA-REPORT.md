# QA report

Build `8379f73e7334` (the App version in Settings), content `2026-12-26-e61ad636`, tested on 2026-12-26. Code: commit `6033c38`. Building again from that commit gave the same version. Everything ran on Linux with desktop Chrome. **Nothing ran on an iPhone.**

## Verdict

**M1 is not complete.** The app is built and every automatic check passes. It is online at <https://sai-c2.github.io/mimi/>. These release gates are open, and only the owner can close them:

1. None of the nine iPhone rows of section 8 has been run ([IPHONE-CHECKLIST.md](../IPHONE-CHECKLIST.md)).
2. No person has listened to the 879 sounds. They were only measured.

No native speaker has checked the Japanese. The spec allows that for the pilot if the sentences are marked, and they are.

## What ran

| Check | Command | Result | Log |
|---|---|---|---|
| Content check, type check, build | `npm run build` | passed, 0 review items waiting | `evidence/logs/build.log` |
| Unit and simulation, with 365 days | `npm test` | 361 of 361 | `evidence/logs/vitest.log` |
| Sound files | `npm run voice:verify` | 879 clips in 873 files, 0 failures | `evidence/logs/voice-verify.log` |
| Browser, 390 × 844 | `npm run e2e` | 8 of 8 scripts | `evidence/logs/e2e-390x844.log` |
| Browser, 375 × 667 | session A and B, typed, speaking, day 15 | 5 of 5 | `evidence/logs/e2e-375x667.log` |
| Browser, 430 × 932 | session B, typed, speaking | 3 of 3 | `evidence/logs/e2e-430x932.log` |
| Offline and update, this build | `update.mjs --dist dist` | 9 of 9 steps | `evidence/logs/update-dist.log` |
| Offline and update, sample site with two versions | `update.mjs` | 13 of 13 steps | `evidence/offline-update-fixture.log` |
| Live address, 2026-12-26 | hash of every file, then install gate, download and offline reload in Chrome | 885 of 885 files identical, 884 of 884 stored, opens offline | `evidence/logs/live-site.log` |

The browser scripts use a clock that can be moved forward and a fake microphone. They show that the steps work, not how a session feels.

## Reviews

- **Second model (Sonnet 5.6; the course was written by Opus 5.6).** First pass on 297 items: 269 fine, 22 small points, 6 to fix. Changed texts were judged again. No fix is open. Three small points were kept, with the reason in `content/reviews/second-model.json`. A model is not a native speaker.
- **Code review by a separate agent of the same model family.** It found 8 defects and some smaller points. All were fixed. It is not an independent audit.
- **Pictures.** A selection of the fresh screenshots was looked at in all three sizes. No clipped text and no overlaps were seen.

## Where the app differs from the spec

| Point | Difference |
|---|---|
| Block limits | A card that is already open gets up to one more minute, so reviews can last 10 minutes instead of 9 and new prompts 4 instead of 3. The 30-minute stop holds. |
| New words in the pilot | About 32 to 34 in our simulation. The spec expected about 36. |
| A missed week | Cleared in 2 to 3 study days early on, but 5 to 21 late in a year. The spec says 3. |
| Word list | 予約, ＡＴＭ, アニメ, ゲーム and お願いします are not on the open N5 list. The spec itself requires them. |
| Dictionary | JMdict from April 2021, not a current one. |

## Known limits

- The session length in Progress comes from the app's own clock, which stops when the app is not on screen. Only row 12 of the checklist tests the real time.
- Test voice `held` and training voice `f2` have nearly the same pitch.
- A word heard correctly on day 0 gets no cards at all, so its reading and speaking are never trained.
- Speaking results are counted but not shown in Progress. Dictation results are not kept.
- The app makes safety copies before a restore, but has no screen to bring one back.
- "This looks wrong" is missing on shadowing lines and in the tests. The unseen dialogues play sound only and carry no "not checked" mark.
- The loop button, reduced motion and colour contrast have no automatic test.
- The recipe for interrupting an update on a phone has not been tried.
- The code has no licence file.

## Best screenshots

In `evidence/screens/e2e/`: `a-today`, `a-ear-hidden`, `a-ear-revealed`, `a-pairs-answer`, `typed-corrected`, `b-recorded`, `b-summary`, `final-progress-tests`. The numbers in them come from the test scripts, not from a learner.
