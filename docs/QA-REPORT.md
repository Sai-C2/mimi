# QA report

**This report describes build `598aa1079137` (the App version in Settings), content `2026-12-30-2f4750ce`, tested on 2027-01-01. It is a candidate and not online yet. Online is build `4eb07b76f2fd`.**

Changed since `4eb07b76f2fd`: the 319 files that the three lesson voices and the three voices of the unseen dialogues say are brighter. They are the same recordings. The sound pairs, in practice and in the test, and the recordings of people did not change, nor did the app's own code.

Changed in `4eb07b76f2fd` since `68236093a323`: 240 practice sounds of the pairs are brighter (every word of `f1`, `f2` and `m1`), 15 practice sounds are other takes (あに, かこ, らん and なん from `f1`, ライト and ナイト from `f2` and `m2`, ナイト, ラマ and なま from `m1`, ライス, ナイス, パス and バス from `m2`), and in 6 files the end is treated a little differently. No sound of the pair test changed. The checks of the sounds became stricter, see Reviews.

Build `68236093a323` had brought new sounds for all pairs. Compared with build `c90659b65a49` before it, all 400 sounds of the sound pairs are new, in the test and in practice. Three other sounds are new because they were cut off at their start or end: 七時に起きます。, すみません。あの黒いかばんはいくらですか。 and ＡＴＭ from Li. The other sounds are the same recordings, some with a softer end. VOICEVOX and its engine are gone from the app. The app's own code changed only in which credit it names first. What the two critics found is fixed or listed under Known limits, see Reviews.

## Verdict

**M1 is not complete.** The app is built and every automatic check passes. An earlier build is online at <https://sai-c2.github.io/mimi/>. These release gates are open, and only the owner can close them:

1. None of the nine iPhone rows of section 8 has been run ([IPHONE-CHECKLIST.md](../IPHONE-CHECKLIST.md)).
2. No person has listened to all 840 sounds. All were measured. Speech recognisers heard the 719 made files and the 113 recordings of people. The owner chose the woman's voice from samples. On 2027-01-01 the owner called the voice "finally a lot better" during the pair test of build `4eb07b76f2fd`, and New dialogue on the same build "so muffled again". Nothing was said yet about the sentences of the lessons.
3. **It is not proven that the choppy sounds are gone.** On build `c90659b65a49`, with the rebuilt player, the owner still found the pair test "slightly muffly and choppy". Those were the last VOICEVOX sounds, and recognisers understood only 56 of the 80 test words. They are replaced since build `68236093a323`, and the owner likes the new one better. Whether the dialogues are clear now, only the owner can hear.

No native speaker has checked the Japanese. The spec allows that for the pilot if the sentences are marked, and they are.

## What ran

| Check | Command | Result | Log |
|---|---|---|---|
| Content check, type check, build | `npm run build` | passed, 0 review items waiting | `evidence/logs/build.log` |
| Unit and simulation, with 365 days | `npm test` | 568 of 568 | `evidence/logs/vitest.log` |
| Sound files | `npm run voice:verify` | 840 clips in 832 files, 13.30 MB, 0 failures. Since 2027-01-01 the limit for a hiss holds for all made sounds. New on 2026-12-31: in pair words it refuses a hiss sharper than in any recording of a person, measured in short pieces above 4 kHz against the loudest voice (`hissLevel`), and a stop of more than 130 ms that either recogniser wrote as っ. Since 2026-12-30 it also refuses rushed pair words, sounds cut off at full strength, clicks, ticks at the end, and pairs in which one word is said slower than the other | `evidence/logs/voice-verify.log` |
| The right word in each of the 113 finished recordings | two speech recognisers, SenseVoice and ReazonSpeech, on the cleaned files | Both heard the word in 106. One of the two did in the other 7: 家 (`tm`, `kw`), 中 (`kw`), 予約 (`tm`), 部屋 (`kw`), 置く (`km`), 言う (`km`). A recogniser does not judge how natural a clip sounds | `evidence/audio/recordings-heard.json` |
| Speech lost by cleaning the recordings | `tools/voice/compare.py`, before and after in steps of 10 ms | 22 of 113 lost a quiet piece, 20 ms at most | `evidence/audio/recordings-compared.txt` |
| The right words in the 719 made files | `tools/voice/listen.py`: SenseVoice and a hiragana recogniser, energy above 8 kHz, pitch curve | The 400 pair words were heard as finished MP3 files, the way the app plays them. The hiragana recogniser wrote 294 exactly, long vowels included, 88 with one letter different, 14 with two and 4 with three. For every pair word at least one of the two wrote exactly this word, or one that sounds the same. Neither wrote the other word of the pair, with one exception: for 号 (ごう) SenseVoice writes the number 5 in all five voices, and 5 is also 五 (ご), its partner. There the hiragana recogniser wrote ごう. The check reads the transcripts itself. An earlier version of this report said 319 exact, because it left long vowels out of the count. The other 319 were heard as source files, before the last step to MP3: 196 exactly, 41 with one beat off. 82 of these 319 have a written reason for a larger difference, and so do 23 pair words. This is evidence that the words can be understood, not proof that each one is right: the takes were chosen by the same test, and where the two recognisers disagree nobody has decided by ear. It says nothing about how good the voices are | `evidence/audio/speech-heard.json` |
| The 327 clips that became brighter, before and after | the same two recognisers, on the finished files | About as well understood as before. The hiragana recogniser came further from the text in 15 clips and nearer in 11, by one to three letters. That includes one line of each unseen dialogue that is one letter further. SenseVoice wrote the same in 321. In 5 of the other 6 it wrote the same words in other characters, in `slow/d3/1` カバン became 鞄バン, which is unclear. Three exceptions: in `gap/d3/2` the hiragana recogniser now writes だい for ない, in one line of an unseen dialogue an extra む, in another a は for か. SenseVoice has the right words in all three. This does not show that they sound better or that no clip became less clear to a person | `evidence/audio/brighter-heard.json`, all transcripts |
| The trained difference in each of the 200 pairs | an estimate of its length in milliseconds, `tools/voice/contrast.ts` | all above their limits. It says how much longer or earlier something is, not which sound: a dragged ending would pass as a long vowel. That the word is the right one rests on the recognisers in the row above. The start of the voice is now looked for in the first syllable only, which corrected たく from `m1` from 207.5 to 45 ms. な and ら at the start of a word are now measured there, in the first quarter of a second. What follows is cut off first: 46 of 150 changed endings moved the result of the commit before, now none does. Before, a later sound was counted too, and six pairs of practice only seemed to pass. They have new takes. Smallest in practice: 25 ms earlier voice in きん and ぎん (`f2`), 70 ms for a long vowel (`m1`), 75 ms for っ (`f1`), 77.5 ms for ん (`m1`), 17.5 ms for な (`m1`). Smallest in the pair test: 57.5, 107.5, 100, 102.5 and 32.5 ms, each at least 1.7 times its limit | `evidence/audio/report.json` |
| Pace inside a pair | `paceGap` in `tools/voice/contrast.ts`: the end both words share, and the length of a beat | In the test one word is said at most 1.27 times slower than the other (limit 1.35), in practice 1.54 times (limit 1.75, ちず and チーズ from `f1`). ご and ごう could not be compared, because one beat stretches by itself. An earlier try, commit ec53cf7, never online, had 2.4 times in かど and カード of the test. The old VOICEVOX voice had 1.05, this one 1.17 | `evidence/audio/report.json` |
| Length of the pair words | `LIMIT.wordMs` in `tools/voice/verify.ts` | Shortest with two beats: 0.29 s in the test, 0.22 s in practice (つら, `f2`). Shortest with three: 0.42 s in the test, 0.35 s in practice. ビール lasts 0.59 s in the test, the old one 0.4 s | `evidence/logs/voice-verify.log` |
| Melody of the recordings | pitch curve of each source clip against the pattern the app teaches, read by Claude | Clips with another melody were left out. 昨日 is said flat, an accepted form | not kept |
| Browser, 390 × 844 | `npm run e2e`, in one run | 10 of 10 parts, all passed. The new part `sounds` plays the twelve numbered sounds and a word in Chrome | `evidence/logs/e2e-390x844.log` |
| Browser, 375 × 667 | day 0, day 15, keyboard | 3 of 3 on build `eb2ef70f5315`, older than this one | `evidence/logs/e2e-375x667.log` |
| Browser, 430 × 932 | day 0 | 1 of 1 on build `eb2ef70f5315`, older than this one | `evidence/logs/e2e-430x932.log` |
| What leaves the app over many words | recording of the output in Chrome | done for older players only, not for this one | not kept |
| Offline and update, this build | `update.mjs --dist dist` | 9 of 9 steps | `evidence/logs/update-dist.log` |
| Offline and update, sample site with two versions | `update.mjs` | 14 of 14 steps | `evidence/offline-update-fixture.log` |
| Update from builds `4eb07b76f2fd` and `68236093a323`, with cards, reviews and an open session. From older ones it was last tested on earlier builds | `npx tsx tests/offline/upgrade.ts <old site>` | 4 of 4 steps, each | `evidence/logs/upgrade-from-*.log` |
| The same updates in the middle of the pair test | `npx tsx tests/offline/upgrade-pairs.ts <old site>` | 3 of 3 steps, each: the nine old answers and their stored trials stay, the new version is running, and for trial 10 the app gets only files of the new version, offline, with the right hash. Which of them is on the loudspeaker the test cannot tell | `evidence/logs/upgrade-pairs-from-*.log` |
| The same updates in the middle of the day 0 test New dialogue | `npx tsx tests/offline/upgrade-dialogue.ts <old site>` | 4 of 4 steps, each: the two listens, the ten answers and three typed lines stay, and line 4 plays to its end in the app, offline, and is typed. The app itself asked for the new file of line 4, and what it got has the right hash. As a control, a line whose sound was deleted is reported as not played. Chrome runs without a loudspeaker. An update during the listens or the questions was not tried | `evidence/logs/upgrade-dialogue-from-*.log` |
| The same updates in the middle of the day 0 word check | `npx tsx tests/offline/upgrade-test.ts <old site>` | 3 of 3 steps, each: five old answers and word 6 are there | `evidence/logs/upgrade-test-from-*.log` |
| Fixture galleries of all screens | `node dev/screens.check.mjs`, `node dev/session.check.mjs` | 29 of 29 on build `beefc2819782`, not repeated | not kept |
| Live address, build `4eb07b76f2fd`, the version before this one, 2026-12-31 | hash of every file, then install gate, download and offline reload in Chrome | 962 of 962 files identical, 961 of 961 stored, opens offline | `evidence/logs/live-site.log` |

The browser scripts use a clock that can be moved forward and a fake microphone. They show that the steps work, not how a session feels.

## Reviews

- **Second model (Sonnet 5.6; the course was written by Opus 5.6).** First pass on 297 items: 269 fine, 22 small points, 6 to fix. Changed texts were judged again. No fix is open. Three small points were kept, with the reason in `content/reviews/second-model.json`. A model is not a native speaker.
- **Code review by a separate agent of the same model family.** It found 8 defects and some smaller points. All were fixed. It is not an independent audit.
- **Two critics (2026-12-29).** A Claude agent and Codex (gpt-6.3-astra, effort high) worked apart from the same brief, [CRITIC.md](CRITIC.md). Reports: [docs/audits/](audits/). They found real faults, among them lost answers after closing the app at the wrong moment, right answers marked wrong, and a stray sound before a word. Neither could listen or had an iPhone. Seven rounds. Last verdicts, on commit 7ece551: Claude "ship", Codex "ship after fixes" with one line named. That line and one label were changed afterwards and tested.
- **The same two critics on the new player (2026-12-30).** Eight rounds, [report](audits/2026-12-30-player-both.md). They found faults in every version of it, among them a word that went on from its middle, a silent player that could be started from the locked screen, and a slow phone that deleted a good offline sound. Last verdicts: Claude "ship" on commit 665a27d, Codex "ship" on ea89fa0, the player of this build. The one change between the two is the one both had proposed.
- **The Claude critic on the new sound pairs (2026-12-30).** Four rounds, [report](audits/2026-12-30-pairs-claude.md). It found words cut off or too short, pairs whose pace gave the answer away, and a tick at the end of two words. Last verdict: "ship after fixes", and the fixes are in this build. Codex has not checked these voices: the owner's computer was off, and the owner chose to publish without it this once (2026-12-31).
- **Codex on the new sound pairs (2026-12-31).** gpt-6.3-astra, effort high, on commit ac15815, [report](audits/2026-12-31-pairs-codex.md). It finished ten minutes after that version went online. Verdict: "ship after fixes", with three blockers: a count of exact words that was too kind, practice voices duller than before, and documents that mixed up candidate and live site. All six findings are fixed in this build or named under Known limits. The Claude critic then looked at the first repair, commit dd9b2ff, and found hisses that had become too sharp, two words that sounded as if they had a っ, a wrong update test and logs of another build. Codex looked at the same commit and found the same, and also that はら and わら counted as one word, and that な at the start of a word was still judged by the word's end. All of that is fixed, and five more words with the same faults were found and replaced. Both then looked at commit 084d2c7. Claude: "ship". Codex: "ship after fixes", better for the owner than the live version, no sound needs another take, but two of these checks were still too loose: the pitch of the ending still counted for な and ら, and っ was looked for in one recogniser only. Both are stricter now and every sound passes. The files that went online are the ones both looked at.
- **Both critics on the brighter dialogues (2027-01-01).** On commit bebe721, [report](audits/2027-01-01-dialogues-both.md). Both: "ship after fixes", better for the owner than the live version. The main finding of both was that a plain shelf had hardly changed the first voice of New dialogue, and Codex showed why: most moments of these voices are much duller than their average. What was done about each finding is in the report.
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

- The cause of the choppy sounds on the owner's iPhone is likely, not proven. Settings, Check the sound, "Something sounds choppy" plays twelve sounds in different ways to narrow it down.
- When iOS takes back the permission to play, the first word after that can need a second tap. A phone that asks for a tap before every sound is not supported.
- When the phone gives no sound at all, the message comes after up to about 7.5 seconds. A headphone that needs more than 2 seconds to wake up can cost the first word.
- A silent player keeps the phone's sound on while Mimi is open. What that costs in battery was not measured.
- If a phone fails twice to open a good file, and slowly, the file is fetched again. Offline that sound is missing until the next connection. Older builds did the same.
- The feel of the new keyboard under real thumbs is not known. Two keys at once, fast taps and holding delete were tried with simulated touches only.
- In dictation a missing kanji suggestion can hint at a mistake. Dictation is not graded.
- The session length in Progress comes from the app's own clock, which stops when the app is not on screen. Only row 12 of the checklist tests the real time.
- The owner began the day 0 word check with earlier builds. Its first words were heard with older voices and marked by the owner, the rest are chosen among four and marked by the app.
- The new voices are made by a model, one to ten takes per sentence. Checks look for wrong words, stray sounds, dull sound, questions that do not rise and wrong lengths. They cannot tell whether a sentence sounds natural. Questions are left out of the check for ticks, because a rising end can look like one, and so are endings with several such pulses, because a creaky vowel belongs to the word. The check reads the end from every possible starting point and more than half must agree, so silence before a word no longer changes it. Two recorded words (`word/w023/kw`, `word/w024/tm`) end in such a pulse and were left as they were said.
- 105 of the 719 made files have a note because one recogniser wrote something else, mostly kanji read another way. 入ります was made from kana, yet is written いります by it. ＡＴＭ from Li is the least certain word.
- Voices have little sound above 8 kHz in sentences without s, sh, ch, ts or z. Whether 見る？, 電話、終わった？ or どんなゲーム？ sound dull needs an ear.
- ち is accepted for ティ in ＡＴＭ, with a message that names the right sound.
- In the pair test each word keeps its side on day 15.
- Before iOS 15.4 a second window is not stopped, only joined.
- The accents of the new sentences follow the model, not the written accents. The pitch curves were compared and clear differences made again, but nobody has confirmed them.
- 39 of the 76 recorded words have one speaker, so a card always sounds the same. Kanji alive does not say which accent its speakers have.
- In pair practice the second woman (`f2`) is close in pitch to the test voice `held`. They are different voices, made from different descriptions.
- The new pair voices were not told where the pitch falls. In 10 of the 195 pairs that should have the same melody, the usual distance between the two words is more than 4 semitones (computer estimate, wrong for a creaky voice), so the melody can help. None of these 10 is in the test. This is a middle value over the whole word, so a difference at the start does not show in it: in eleven voicing pairs, such as てんき and でんき from `m1` or きん and ぎん in the test (5 semitones), the word with the voiceless sound starts 4 to 9 semitones higher. Some of that is natural after a voiced sound. A few practice words, such as わな from `f1`, seem to rise where the written accent falls. The old engine kept this exact.
- About 130 of the 400 pair words were said after 次は or はい and cut out in the pause, because the voice was unclear on the word alone or its partner was said at another pace.
- About 110 pair words, 52 of them in the test, were made with a slowed sample of the voice, so that the model speaks slower. The sound itself was not stretched.
- Three practice voices came out duller than the old ones and than recorded people. Their voiced sounds are now lifted above 1.8 kHz (`f1`, `f2`) or 7 kHz (`m1`), the same for every word of a voice. A hiss is not lifted. The sharpest hiss in a recording of a person stands at -5.7 dB against the voice (まつ). To stay clear of that, a hiss above -7 dB is turned down to -7, as in チーズ and しんかい from `f1`. That is by this project's measure. With another one Codex still finds ちず and しどう from `m1`, unchanged from the live version, and チーズ from `f1` a little above it. Voiced sounds, middle of all words, in dB of the whole:

  | Voice | 2 to 4 kHz | 4 to 6 | 6 to 8 | 8 to 10 |
  |---|---:|---:|---:|---:|
  | recorded people | -18.9 | -32.0 | -33.6 | -34.5 |
  | `f1` before, now | -22.9, -19.5 | -32.5, -28.7 | -38.1, -34.7 | -35.8, -32.0 |
  | `f2` before, now | -23.0, -18.4 | -36.4, -30.4 | -41.6, -34.4 | -43.8, -35.5 |
  | `m1` before, now | -16.1, -16.0 | -38.5, -37.9 | -32.6, -29.7 | -53.4, -46.9 |

  `m1` still has less than people from 4 to 6 and above 8 kHz, also in ビル and ビール (-52 dB from 8 to 10). A stronger lift was tried and dropped, because a recogniser then wrote ひって for きって. `f1` has 3 dB more than people from 4 to 6. These are measurements. Whether the voices sound clear on the iPhone, only the owner can hear.
- The voices of the sentences and dialogues were duller than the recorded people and than the test voice of the pairs. Since 2027-01-01 the woman of the lessons (`s1`) has a shelf of 3 dB above 1.8 kHz. The other five are clear in a few loud vowels and dull in the rest, so they get back, moment by moment, 0.7 of what they lack (`fillIn` in `tools/voice/dsp.ts`), 16 dB at most. Quiet moments and hisses are left alone. A loud n or m is lifted with the vowels and stays duller than they are, but by less: in `gap/d3/2` (たかくない) the hiragana recogniser now writes だ for な, SenseVoice does not. The usual voiced moment (21 ms, the middle of all moments of a clip, then of all clips without the slow ones), in dB of its own whole, before and now. The table above adds up the energy of whole clips, which hides this, so its numbers are not comparable:

  | Voice | 2 to 4 kHz | 4 to 6 | 6 to 8 | 8 to 10 |
  |---|---:|---:|---:|---:|
  | recorded people | -21.8 | -35.3 | -37.1 | -36.2 |
  | pair test voice | -22.6 | -27.9 | -31.0 | -34.7 |
  | woman of the lessons (`s1`) | -26.8, -24.3 | -35.6, -32.7 | -43.2, -40.4 | -38.3, -35.5 |
  | man of the lessons (`s2`) | -20.8, -18.3 | -50.8, -40.9 | -41.2, -33.4 | -58.2, -44.2 |
  | other man (`s3`) | -12.0, -11.7 | -43.3, -35.6 | -39.1, -33.0 | -47.3, -38.7 |
  | unseen dialogues, `ta1` | -20.6, -19.4 | -38.4, -33.2 | -48.4, -37.3 | -57.1, -43.0 |
  | unseen dialogues, `ta2` | -34.9, -26.9 | -52.6, -40.6 | -39.3, -33.5 | -58.3, -44.2 |
  | unseen dialogues, `ta3` | -13.2, -12.4 | -43.3, -36.6 | -37.1, -32.1 | -48.3, -39.8 |

  The pair test voice is still clearer than all of these: between 4 and 6 kHz it has -28, `s1` and `ta1` -33, `s3` and `ta3` -36 to -37, `s2` and `ta2` -41. Compared with the recorded people, `s2` and `ta2` are 5 to 6 dB under them between 4 and 6 kHz, `s1` 3 dB between 6 and 8, and five of the six 3 to 8 dB above 8. `s3` and `ta3` have more than people from 2 to 4 kHz, which can sound sharp. The practice voice `m2` was not lifted. A lift can only bring out what the recording has. If these voices still sound muffled on the iPhone, new recordings are the next step.
- Dialogues are spoken faster than the single words of the pair test, about 8 beats a second against 5 (Codex's measurement). Straight after that test, New dialogue can be harder to follow for that reason alone.
- The owner had begun the unseen dialogue of day 0 with the duller voices, so a small part of a gain on day 15 can come from the clearer sound. Saved answers stay in an update. A line that is being typed and not yet checked does not.
- One gap sound (`gap/d1/4`) starts 0.1 s earlier than before, with a faint breath.
- Many practice words are still short: 39 of 140 words with two beats last less than 0.29 s and 25 of 124 with three less than 0.4 s. The model says them that way.
- In きて, きた and きって the き can be almost voiceless, as in normal speech. There the word is carried by its rhythm.
- The new test voice makes some differences larger than the old one did and some smaller (middle of eight pairs, new against old): voicing 85 against 59 ms, long vowel 173 against 133, ん 146 against 99, っ 145 against 175, な 43 against 51. So a change from day 0 to day 15 can come a little from the voice, for the words the owner already answered.
- The owner's first answers of the day 0 pair test were given to the old test voice. They stay, so day 0 and day 15 differ in voice for those few of the 160.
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

In `evidence/screens/e2e/`: `baseline-word-type`, `baseline-word-meanings`, `baseline-word-right`, `baseline-word-wrong`, `baseline-dialogue-type`, `a-today`, `a-ear-type`, `a-ear-wrong`, `a-ear-good`, `say-missing`, `a-pairs-answer`, `typed-corrected`, `b-recorded`, `b-summary`, `sounds-numbers`, `final-progress-tests`. The numbers in them come from the test scripts, not from a learner.
