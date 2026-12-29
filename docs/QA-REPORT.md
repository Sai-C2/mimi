# QA report

Build `52ee3dd6be32` (the App version in Settings), content `2026-12-29-a046b2b6`, tested on 2026-12-29. Compared with build `c126ee8209e1`, all sentences, dialogues, unseen dialogues and the 23 words without a recording have new voices, made with Irodori-TTS v5 Small. The sound pairs did not change. What the two critics found is fixed or listed under Known limits, see Reviews.

## Verdict

**M1 is not complete.** The app is built and every automatic check passes. It is online at <https://sai-c2.github.io/mimi/>. These release gates are open, and only the owner can close them:

1. None of the nine iPhone rows of section 8 has been run ([IPHONE-CHECKLIST.md](../IPHONE-CHECKLIST.md)).
2. No person has listened to all 839 sounds. All were measured. Speech recognisers heard the 317 new files and the 114 recordings of people. For the 400 pair sounds the engine reported what it read. The owner chose the woman's voice from samples, and has not yet heard the sentences.

No native speaker has checked the Japanese. The spec allows that for the pilot if the sentences are marked, and they are.

## What ran

| Check | Command | Result | Log |
|---|---|---|---|
| Content check, type check, build | `npm run build` | passed, 0 review items waiting | `evidence/logs/build.log` |
| Unit and simulation, with 365 days | `npm test` | 498 of 498 | `evidence/logs/vitest.log` |
| Sound files | `npm run voice:verify` | 839 clips in 831 files, 12.23 MB, 0 failures | `evidence/logs/voice-verify.log` |
| The right word in each of the 114 finished recordings | two speech recognisers, SenseVoice and ReazonSpeech, on build `c126ee8209e1` (same files) | Both heard the word in 108. One of the two did in the other 6: 友達 (`km`), 家 (`tm`), 中 (`kw`), 予約, 置く, 重い. A recogniser does not judge how natural a clip sounds | `evidence/audio/recordings-heard.json` |
| The right words in the 317 new clips | `tools/voice/listen.py`: SenseVoice and a hiragana recogniser, energy above 8 kHz, pitch curve | 317 files. The hiragana recogniser heard 195 exactly and 40 with one beat off. 82 have a written reason for a larger difference. Each entry names the file by its hash | `evidence/audio/speech-heard.json` |
| Melody of the recordings | pitch curve of each source clip against the pattern the app teaches, read by Claude | Clips with another melody were left out. 昨日 is said flat, an accepted form | not kept |
| Browser, 390 × 844 | `npm run e2e`, in two runs | 9 of 9 parts, all passed | `evidence/logs/e2e-390x844.log` |
| Browser, 375 × 667 | day 0, day 15, keyboard | 3 of 3 on build `eb2ef70f5315`, older than this one | `evidence/logs/e2e-375x667.log` |
| Browser, 430 × 932 | day 0 | 1 of 1 on build `eb2ef70f5315`, older than this one | `evidence/logs/e2e-430x932.log` |
| What leaves the app over many words, old way | recording of 12 words, each played twice, in Chrome | all 24 match their files (at least 34 dB above the difference), the last as well as the first. The fault was not in the app's own signal | not kept |
| The same, new way | 30 words, 60 plays | 58 match (at least 33 dB). Two had one slip of 128 samples in one of their two plays, exactly one slice of the live recorder that the test itself adds. No live sound path is opened by the app | not kept |
| Offline and update, this build | `update.mjs --dist dist` | 9 of 9 steps | `evidence/logs/update-dist.log` |
| Offline and update, sample site with two versions | `update.mjs` | 13 of 13 steps | `evidence/offline-update-fixture.log` |
| Update from build `c126ee8209e1`, with cards, reviews and an open session | `npx tsx tests/offline/upgrade.ts <old site>` | 4 of 4 steps | `evidence/logs/upgrade-from-c126ee8209e1.log` |
| The same update in the middle of the day 0 word check | `npx tsx tests/offline/upgrade-test.ts <old site>` | 3 of 3 steps: five old answers and word 6 are there | `evidence/logs/upgrade-word-check.log` |
| Fixture galleries of all screens | `node dev/screens.check.mjs`, `node dev/session.check.mjs` | 29 of 29 | not kept |
| Live address, 2026-12-29 | hash of every file, then install gate, download and offline reload in Chrome | 961 of 961 files identical, 960 of 960 stored, opens offline | `evidence/logs/live-site.log` |

The browser scripts use a clock that can be moved forward and a fake microphone. They show that the steps work, not how a session feels.

## Reviews

- **Second model (Sonnet 5.6; the course was written by Opus 5.6).** First pass on 297 items: 269 fine, 22 small points, 6 to fix. Changed texts were judged again. No fix is open. Three small points were kept, with the reason in `content/reviews/second-model.json`. A model is not a native speaker.
- **Code review by a separate agent of the same model family.** It found 8 defects and some smaller points. All were fixed. It is not an independent audit.
- **Two critics (2026-12-29).** A Claude agent and Codex (gpt-6.3-astra, effort high) worked apart from the same brief, [CRITIC.md](CRITIC.md). Reports: [docs/audits/](audits/). They found real faults, among them lost answers after closing the app at the wrong moment, right answers marked wrong, and a stray sound before a word. Neither could listen or had an iPhone. Codex's last verdict (round 4) was "ship after fixes", and Claude's (round 3) the same. What they asked for was fixed or is listed in the reports. The fixes after round 4 are covered by new tests, but no critic has read them.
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
- The owner began the day 0 word check with earlier builds. Its first words were heard with older voices and marked by the owner, the rest are chosen among four and marked by the app.
- The new voices are made by a model, one to ten takes per sentence. Checks look for wrong words, stray sounds, dull sound, questions that do not rise and wrong lengths. They cannot tell whether a sentence sounds natural.
- 82 of the 317 new files have a note because one recogniser wrote something else, mostly kanji read another way. 入ります was made from kana, yet is written いります by it. ＡＴＭ from Li is the least certain word.
- Voices have little sound above 8 kHz in sentences without s, sh, ch, ts or z. Whether 見る？, 電話、終わった？ or どんなゲーム？ sound dull needs an ear.
- ち is accepted for ティ in ＡＴＭ, with a message that names the right sound.
- In the pair test each word keeps its side on day 15.
- Before iOS 15.4 a second window is not stopped, only joined.
- The accents of the new sentences follow the model, not the written accents. The pitch curves were compared and clear differences made again, but nobody has confirmed them.
- 40 of the 77 recorded words have one speaker, so a card always sounds the same. Kanji alive does not say which accent its speakers have.
- In pair practice the second woman (`f2`, 琴詠ニア) is close in pitch to the test voice `held`. They are different speakers.
- How loud the effects are next to the voices was not judged by ear.
- The pictures were chosen by Claude. Abstract words have a loose match, such as a bullseye for "practice".
- A word heard correctly on day 0 gets no cards at all, so its reading and speaking are never trained.
- Speaking results are counted but not shown in Progress. Dictation results are not kept.
- The app makes safety copies before a restore, but has no screen to bring one back.
- Free listening holds "Continue" back for the ten protected minutes the spec asks for. A critic found the grey button annoying. The owner decides.
- "This looks wrong" is missing on shadowing lines and in the tests. The unseen dialogues play sound only and carry no "not checked" mark.
- The loop button, reduced motion and colour contrast have no automatic test.
- The recipe for interrupting an update on a phone has not been tried.
- The code has no licence file.

## Best screenshots

In `evidence/screens/e2e/`: `baseline-word-type`, `baseline-word-meanings`, `baseline-word-right`, `baseline-word-wrong`, `baseline-dialogue-type`, `a-today`, `a-ear-type`, `a-ear-wrong`, `a-ear-good`, `say-missing`, `a-pairs-answer`, `typed-corrected`, `b-recorded`, `b-summary`, `final-progress-tests`. The numbers in them come from the test scripts, not from a learner.
