# Critic round 1 (Codex), build c126ee8209e1, commit 7a34fed

Codex CLI, model gpt-6.3-astra, effort high, 2026-12-29. **Verdict: do not ship.** 24 blockers and 8 major points. This is a shortened copy: the wording is condensed, nothing is left out that needs a fix. The full answer is on the owner's computer in `mimi-audit-evidence/critic-round1-codex.md`.

Codex ran the published build and the repository's functions. It could not listen and had no iPhone.

| # | Finding | Where | Smallest fix it proposes |
|---|---|---|---|
| 1 | **A checked answer can disappear.** Type a word, press Check, see the verdict, close Mimi before choosing the meaning: the word starts again. Nothing was in IndexedDB. Listening cards and dictation also keep half answers in memory. (Ran) | `WordTest.tsx:34,44-68`, `cards.tsx:71-94`, `practice.tsx:104-132` | Save the spelling and the step before showing the verdict. Resume at the meaning |
| 2 | **A second window can erase finished answers** of the word check. (Ran) | `AssessmentScreen.tsx`, `store.ts`, `db.ts:232-252` | Compare a stored revision, or merge |
| 3 | **Restore does not warn** when the backup has fewer word-check answers. (Ran) | `RestoreSheet.tsx`, `db.ts:255-267` | Compare assessment answers. Make the safety copy recoverable |
| 4 | **Sound-pair practice.** Answer 1 of 40, reload before Next, answer again: two trials are stored for one question. With a full disk (QuotaExceededError on the trial) Mimi shows a warning but lets Next go on with nothing stored. (Ran) | `practice.tsx:39-61`, `store.ts:232`, `session.ts:212-215`, `PairTest.tsx:39-43` | A stable id per planned attempt. Store the answer and the position together. After a failed write keep the answer and offer Retry |
| 5 | **Coming back online does not look for an update.** The time of the last check is stored before `reg.update()` succeeds, a failure is ignored, and the next check waits an hour. Settings has no manual check. (Ran) | `offline.ts:107-140`, `SettingsScreen.tsx:62-76` | Retry on reconnection. Add "Check for updates". Keep "ready offline" and "up to date" apart |
| 6 | **A damaged cached sound blocks the word check.** Settings still says all files are ready, Retry uses the same bad file, and neither typing nor "I can't tell" goes on. (Ran) | `sw.ts:42-52,180-187`, `audio.ts:143-165`, `HearAndType.tsx:11-25` | When decoding fails, drop the cache entry and fetch again. Let the learner go on without the sound |
| 7 | **The effect plays over the word.** For 小さい the second feedback sound overlapped about 580 ms of speech. A quick answer cut the first chime at 216 ms. (Ran) | `audio.ts:128,205,267-280`, `WordTest.tsx:59-68`, `cards.tsx:81-94` | Put speech and effects one after the other by real playback end. Keep the visual verdict immediate |
| 8 | `kumasu` is accepted for 来ます. (Ran) | `missing.ts` | Explicit kana for irregular forms |
| 9 | **Dictation invents long vowels across words.** ともだちとおみえいきます passes for ともだちと うみへ いきます, あにとげーむおしてーるよ passes for あにと ゲームを して いるよ. (Ran) | `answer.ts:44-52,121-164` | Keep the word boundaries of the expected text |
| 10 | **Extra sounds cost nothing in the score.** With あああ after every line of dialogue A the total is 182 of 182, while each line is marked wrong. (Ran) | `answer.ts:161-165`, `measures.ts:98-104`, `DialogueTest.tsx:55-59` | Count inserted sounds |
| 11 | **Romaji with length marks fails:** daijōbu, daijôbu, chīsai, benkyō, kōhī. (Ran) | `kana.ts` | Turn macrons and circumflexes into long vowels |
| 12 | **ゆう for 言う is right alone and wrong in a sentence** (`line/tb/9`). (Ran) | `answer.ts:139-150` | Same rule inside sentences |
| 13 | **Cantonese readings contradict the notes** (行, 電話). 交番 and 仕事 show a made-up Cantonese reading and an empty Mandarin row although the note says they are not modern Chinese words. (Read) | `words.ts`, `build.ts:142`, `parts.tsx:121-130` | Word-level readings. Hide what does not exist |
| 14 | **"Once more" cards skip typing.** (Read) | `cards.tsx:67-77,106-118` | Type there too, without changing the schedule |
| 15 | **"I don't know" and "I can't tell" count as a miss but get no clear sign.** (Ran) | `WordTest.tsx:59-80`, `DialogueTest.tsx:53-60`, `measures.ts:91-104` | A gentle sign and sound, and say that it counts as a miss |
| 16 | **Some meaning choices give the answer away:** 昼ご飯 with tonight, Saturday, Sunday; 一緒 with difficult, big, interesting. (Ran) | `choices.ts` | Alternatives of the same kind |
| 17 | **Answer positions repeat.** All ten correct positions of the two unseen dialogues are the same in the same order. Every lesson uses each position once. (Read) | `dialogues.ts`, `DialogueTest.tsx` | Mix the options, the same way after a resume |
| 18 | **Faces change while one person speaks.** (Read) | `practice.tsx`, `DialogueTest.tsx`, `Buddy.tsx` | Take the face from the speaker |
| 19 | **Claims are too strong.** The install screen promises offline use on the iPhone before that was tested there. Settings promises no network use during study, but updates and repairs use it. (Read) | `README.md`, `InstallScreen.tsx:17`, `SettingsScreen.tsx:161` | Say what is true |
| 20 | **Licences disagree.** README says CC BY-SA 4.0 for JMdict and KANJIDIC2, the credits 3.0. MIT texts of Preact, ts-fsrs, idb and Fluent Emoji are not shipped. WanaKana is credited but not used in the app. Sources of single recordings are not in the release. The terms behind the N5 list are not stated. (Read) | `README.md`, `tools/content/build.ts:192-204`, `check.ts:102` | One truth, and a notices file in the app |
| 21 | **A started download is reported as a finished backup.** The reminder waits for finished sessions, so nobody is reminded during day 0. The checklist deletes the app during a test. (Read) | `backup.ts:123-142`, `store.ts:260-266`, `BackupNudge.tsx`, `IPHONE-CHECKLIST.md` | Different wording. Offer a backup in day 0. Warn in the checklist |
| 22 | **Test times disagree.** Final tests: Today says about 25 minutes, the parts add up to 35. The first tests are 52 without the paper test. The summary of day 14 announces cards instead of tests. (Read) | `TodayScreen.tsx:115,174`, `shared.tsx:13-21`, `Summary.tsx:23,34-37` | One source for all times. Say where to stop. Announce the tests |
| 23 | **"You said it" is counted from a typed word.** (Read) | `cards.tsx:205-209`, `tally.ts:6-17` | Call it what it is |
| 24 | **File counts in the documents differ** (1000/999, 885; true are 960 files, 959 stored). (Read) | `QA-REPORT.md`, `TRACEABILITY.md:21` | Take them from the build |
| 25 | **A lost course file in an old version** can leave "The lessons did not load" for ever, even with a new version waiting. (Ran) | `store.ts:294-313`, `sw.ts:180-192`, `App.tsx:41` | Look for updates without the course. Offer the restart on that screen |
| 26 | **The sound-pair test repeats recordings early** (trials 1 and 3), with fixed sides, and day 15 has the same order. (Ran) | `pairs.ts:67-76`, `store.ts:59,183` | Space the repeats, mix the final test |
| 27 | **Progress can flatter.** Taught words were chosen because they were missed on day 0, so their first score is low by design. A late test is still called day 15. (Read) | `ProgressScreen.tsx:94-110`, `measures.ts:135` | Say so on the screen, with the real date |
| 28 | **Answers to a dialogue's gaps are gone after the session.** (Read) | `Summary.tsx:19`, `session.ts:187` | Keep the count |
| 29 | **With large text the keyboard covers "I can't tell"** (375 × 667 at 32 px, 320 × 568). (Ran) | `hooks.ts:47-64`, `session.css:124-142` | Keep the field, Check and "I can't tell" above the keyboard |
| 30 | **Sessions 6 and 12 shadow the same dialogue twice in a row.** (Read) | `session.ts:17-31,111`, `journey.ts:12-16` | Another dialogue or task |
| 31 | **The model can be played while recording.** (Suspected) | `shadowing.tsx:26-63`, `hooks.ts:155-178` | Switch the players off while recording |
| 32 | **The audio check would let dull speech through again.** Also listen to 面白い `w080/km` and 終わる `w044/km`. (Read) | `tools/voice/verify.ts` | Check the energy above 8 kHz |

**Found sound:** all 418 tests, type check and content check; all 959 published files by size and hash; `daijoubu` on the built-in keyboard; the 100 words, 65 speaking prompts, 38 Chinese notes, dialogues, gaps, grammar notes and 40 pairs were read; an update from `cddcc12d8a91` with an open word check; sixteen simulated pilots.

**Could not check:** anything by ear, a real iPhone, the public address, the legal terms of the sources, whether the course stays free up to N1.
