# QA report

Build `cddcc12d8a91` (the App version in Settings), content `2026-12-28-b4a39d88`, tested on 2026-12-28. Compared with build `26579054e1ee`, sound changed four times, because of what the owner heard on the iPhone. Sounds play through an ordinary audio element instead of live Web Audio (`eb2ef70f5315`, "better" says the owner). The 200 single-word clips were made again, slower (`9158a33d7159`, still choppy at 中). The cracking voice `f2` was replaced (`67127afe43f8`, "sounding like a 5-year old girl"). Now all words, sentences and course dialogues of a woman have the adult voice the owner picked from three samples, made livelier on request. **Only the owner can confirm the cure.** In the content only the credits and voice names changed. Everything ran on Linux with desktop Chrome. **Nothing ran on an iPhone.**

## Verdict

**M1 is not complete.** The app is built and every automatic check passes. It is online at <https://sai-c2.github.io/mimi/>. These release gates are open, and only the owner can close them:

1. None of the nine iPhone rows of section 8 has been run ([IPHONE-CHECKLIST.md](../IPHONE-CHECKLIST.md)).
2. No person has listened to all 879 sounds. They were only measured. The owner heard a sample with two of the eight voices and the first words of the word check, and reported gravelly and choppy sound there. All of a woman's words were remade in the voice the owner then picked from a sample. The livelier version has not been heard by the owner.

No native speaker has checked the Japanese. The spec allows that for the pilot if the sentences are marked, and they are.

## What ran

| Check | Command | Result | Log |
|---|---|---|---|
| Content check, type check, build | `npm run build` | passed, 0 review items waiting | `evidence/logs/build.log` |
| Unit and simulation, with 365 days | `npm test` | 416 of 416 | `evidence/logs/vitest.log` |
| Sound files | `npm run voice:verify` | 879 clips in 871 files, 0 failures. With each new voice some word pairs were too alike in one voice each; one sound in each was lengthened | `evidence/logs/voice-verify.log` |
| Breaks inside vowels, 265 clips of the new woman's voice, before encoding | pitch below 0.6 of the clip's usual pitch, vibration lost, or loudness caving in (`tools/voice/takes.py`) | Words above 1: 1 of 100 (小さい, 1.5). Sentences above 3: 16 of 165, the worst 10.0 (`example/w063`). In a sentence a low, creaky end is partly natural and was not judged by ear. The measure ranked the two words the owner named 2nd and 3rd worst in the first recordings, but found 中 clean in build `9158a33d7159`, where the owner still heard it as choppy | scores in `tools/voice/takes.json` |
| Creak and pitch in the finished files of that voice | pitch below 0.6 of the clip's usual pitch for 20 ms or more | words 2 of 100, example sentences 6 of 100. Median pitch 236 Hz in words, 238 Hz in sentences. The replaced voices spoke words at about 330 and 380 Hz | not kept |
| Browser, 390 × 844 | `npm run e2e`, in two runs | 9 of 9 scripts | `evidence/logs/e2e-390x844.log` |
| Browser, 375 × 667 | day 0, day 15, keyboard | 3 of 3 on build `eb2ef70f5315`. Since then only sound files, credits and the timing of the effect changed | `evidence/logs/e2e-375x667.log` |
| Browser, 430 × 932 | day 0 | 1 of 1 on build `eb2ef70f5315`. The same applies | `evidence/logs/e2e-430x932.log` |
| What leaves the app over many words, old way | recording of 12 words, each played twice, in Chrome | all 24 match their files (at least 34 dB above the difference), the last as well as the first. The fault is not in the app's own signal | not kept |
| The same, new way | 30 words, 60 plays | 58 match (at least 33 dB). Two had one slip of 128 samples in one of their two plays, exactly one slice of the live recorder that the test itself adds. No live sound path is opened by the app | not kept |
| Offline and update, this build | `update.mjs --dist dist` | 9 of 9 steps | `evidence/logs/update-dist.log` |
| Offline and update, sample site with two versions | `update.mjs` | 13 of 13 steps | `evidence/offline-update-fixture.log` |
| Update from build `67127afe43f8`, with 13 cards, 15 reviews and an open session | `npx tsx tests/offline/upgrade.ts <old site>` | 4 of 4 steps, nothing lost | `evidence/logs/upgrade-from-67127afe43f8.log` |
| The same update in the middle of the day 0 word check, with five answers | `npx tsx tests/offline/upgrade-test.ts <old site>` | 3 of 3 steps, nothing lost | `evidence/logs/upgrade-word-check.log` |
| Fixture galleries of all screens | `node dev/screens.check.mjs`, `node dev/session.check.mjs` | all passed on build `26579054e1ee`. The screens did not change since | not kept |
| Live address, 2026-12-28 | hash of every file, then install gate, download and offline reload in Chrome | 1002 of 1002 files identical, 1001 of 1001 stored, opens offline | `evidence/logs/live-site.log` |

The browser scripts use a clock that can be moved forward and a fake microphone. They show that the steps work, not how a session feels.

## Reviews

- **Second model (Sonnet 5.6; the course was written by Opus 5.6).** First pass on 297 items: 269 fine, 22 small points, 6 to fix. Changed texts were judged again. No fix is open. Three small points were kept, with the reason in `content/reviews/second-model.json`. A model is not a native speaker.
- **Code review by a separate agent of the same model family.** It found 8 defects and some smaller points. All were fixed. It is not an independent audit.
- **Pictures.** A selection of the fresh screenshots was looked at in all three sizes. No clipped text and no overlaps were seen.

## Where the app differs from the spec

| Point | Difference |
|---|---|
| Block limits | A card that is already open gets up to one more minute, so reviews can last 10 minutes instead of 9 and new prompts 4 instead of 3. The 30-minute stop holds. |
| Listening cards | The word is typed, then its meaning is chosen among four. The app marks both, and only the meaning is graded. A guess is right one time in four, so some words will pass that recalling would have failed. |
| Speaking cards | The app cannot judge speech. After speaking, the learner types the missing word into the model sentence, and that is graded. |
| Tests of day 0 and day 15 | Words and dialogue lines are typed as well. Results still count understanding only. The pair test keeps its two choices. **The tests now say right or wrong**, without the right answer after a miss. Marks on day 0 are some practice, and day 15 repeats the pair trials, so a small gain there can come from the test itself. |
| Design | The master prompt asks for a restrained design. The owner asked for sound effects, animations, pictures and characters, so there are now many. |
| Keyboard | Mimi has its own keyboard with the iPhone's letter layout. Kanji are suggested only in dictation of a dialogue that was already read, because elsewhere they would give the answer away. |
| New words in the pilot | About 22 to 23 in our simulation, if typing makes a review 14 to 18 seconds and a new prompt 40 to 45. Without typing it was 32 to 34, and the spec expected about 36. Slower reviews lower the number of new prompts by the spec's own rule. The real time on a phone is not known yet. |
| A missed week | Cleared in 2 to 3 study days early on, but 5 to 21 late in a year. The spec says 3. |
| Word list | 予約, ＡＴＭ, アニメ, ゲーム and お願いします are not on the open N5 list. The spec itself requires them. |
| Dictionary | JMdict from April 2021, not a current one. |

## Known limits

- The feel of the new keyboard under real thumbs is not known. Two keys at once, fast taps and holding delete were tried with simulated touches only.
- In dictation a missing kanji suggestion can hint at a mistake. Dictation is not graded.
- The session length in Progress comes from the app's own clock, which stops when the app is not on screen. Only row 12 of the checklist tests the real time.
- The owner began the day 0 word check with earlier builds. Its first words were heard with the old voices and marked by the owner, the rest are chosen among four and marked by the app.
- Two women in the unseen dialogues (`ta1`, `ta2`) are high, at about 340 Hz in sentences. They are unchanged until the owner says whether the day 0 dialogue test has begun, because day 15 must sound the same.
- In pair practice the second woman (`f2`, 琴詠ニア) is close in pitch to the test voice `held`. They are different speakers.
- How loud the effects are next to the voices was not judged by ear.
- The pictures were chosen by Claude. Abstract words have a loose match, such as a bullseye for "practice".
- A word heard correctly on day 0 gets no cards at all, so its reading and speaking are never trained.
- Speaking results are counted but not shown in Progress. Dictation results are not kept.
- The app makes safety copies before a restore, but has no screen to bring one back.
- "This looks wrong" is missing on shadowing lines and in the tests. The unseen dialogues play sound only and carry no "not checked" mark.
- The loop button, reduced motion and colour contrast have no automatic test.
- The recipe for interrupting an update on a phone has not been tried.
- The code has no licence file.

## Best screenshots

In `evidence/screens/e2e/`: `baseline-word-type`, `baseline-word-meanings`, `baseline-word-right`, `baseline-word-wrong`, `baseline-dialogue-type`, `a-today`, `a-ear-type`, `a-ear-wrong`, `a-ear-good`, `say-missing`, `a-pairs-answer`, `typed-corrected`, `b-recorded`, `b-summary`, `final-progress-tests`. The numbers in them come from the test scripts, not from a learner.
