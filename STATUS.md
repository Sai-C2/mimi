# Mimi M1 status

Updated 2027-01-01. Online is build `4eb07b76f2fd`. Build `598aa1079137` with brighter dialogue and sentence voices is a candidate, not online.

## State
Built and tested on a computer. It is online at <https://sai-c2.github.io/mimi/> (branch `gh-pages` of `Sai-C2/mimi`). **M1 is not complete:** nobody has run the iPhone checklist or listened to all the audio. All live files were identical to build `4eb07b76f2fd` when it was published. All automatic checks pass on build `598aa1079137`, the browser tests at 390 × 844. The two other screen sizes were last run on an older build. Results and known limits: [docs/QA-REPORT.md](docs/QA-REPORT.md).

A copy of the repository with its history (`mimi-git-history.bundle`, open with `git clone`) and the finished site (`mimi-site.zip`) are in the project's shared files under `mimi/`.

## Latest changes
- 2027-01-01: the owner called the voice of the pair test "finally a lot better", and then asked "why does new dialogue sound so muffled again". New dialogue is the unseen dialogue of day 0. Only the pair voices had been made brighter, not the voices of the sentences and dialogues. Now all of these are, the unseen dialogues included, five of the six voices moment by moment, because they were dull in most moments and clear in a few. The recordings are the same and every saved answer stays. Both critics looked at a first try, [report](docs/audits/2027-01-01-dialogues-both.md).
- 2026-12-31: Codex checked the new pair voices, after they went online: "ship after fixes". Because of it three practice voices are brighter, 15 practice words have clearer takes, the checks of the sounds are stricter, and the count of recognised words is corrected. No sound of the pair test changed. [Report](docs/audits/2026-12-31-pairs-codex.md).
- 2026-12-30: all 400 sounds of the sound pairs are new, made with Irodori-TTS like the sentences. The owner had said of the pair test, on the rebuilt player: "still slightly muffly and choppy. for example pair 9" (ビール), and wants no old voice left. They were made twice: a critic found ビール still short and some words cut off, so the checks became stricter and every word was chosen again. Every finished file is now heard by a recogniser. The test voice `held` is a new woman who speaks nowhere else. **Do not change her before day 15.** The owner's first answers were given to the old voice and are kept. VOICEVOX and its engine are gone from the code.
- 2026-12-30: the owner heard twelve sounds in a plain video on the iPhone's speaker, and only the one broken on purpose was choppy. So the player was rebuilt: the phone's sound stays on between words, a word waits until it is loaded (up to a limit), and an interrupted word starts again from its beginning (`src/platform/audio.ts`). The cause on that phone is not proven. Settings has twelve numbered sounds played in different ways, in case words are still choppy (`src/platform/sound-ways.ts` says what each number is).
- 2026-12-30: recordings of people lost a deep rumble and the clicks at their ends. The recording of 奥さん was cut off, so it has the two computer voices now.
- 2026-12-29: all sentences, dialogues, unseen dialogues and the words without a recording have new voices, made with the free Irodori-TTS v5 Small. The owner picked the woman ("Woman B") from four samples, after finding the first samples "underwater".
- 2026-12-29: the owner asked for two critics before every version, a Claude agent and Codex. Their brief is [docs/CRITIC.md](docs/CRITIC.md), their reports are in [docs/audits/](docs/audits/). Changed because of them: a restore now warns about test answers, faces belong to the voices, ATM and する words are marked fairly, a lucky guess no longer drops a word, and the unseen conversation can be read after its last test.
- 2026-12-29: 77 words (76 since the next day) are recordings of real people from two free collections (Kanji alive, Tofugu and WaniKani). The owner still heard 小さい as choppy and asked for research, a Codex audit and a decision between repairing and replacing. Both pointed to replacing.
- 2026-12-29: the owner does not want paid voices, because a full course to N1 would need too many.
- 2026-12-28: the owner picked 波音リツ, an adult voice, "but a bit more enthusiastic". She said every word and sentence of a woman for a day, with a stretched melody. 猫使ビィ (`f2`) sounded like a small child, 猫使アル before her cracked inside vowels. In pair practice `f2` is 琴詠ニア.
- The owner had not begun the day 0 dialogue test on 2026-12-29, so its voices could still be replaced. From now on they must stay until after day 15.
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
