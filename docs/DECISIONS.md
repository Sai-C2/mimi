# Decisions

Defaults chosen where the spec was silent, unclear or contradicts itself. One line each, with the reason.

## Where the spec contradicts itself or cannot be met as written

| Decision | Reason |
|---|---|
| Four course words are not on the open N5 list: 予約, ＡＴＭ, アニメ, ゲーム. | The spec requires them: the worked example, and the situations of dialogues 2, 6 and 7. |
| お願いします is used although the list has no row for it. | The spec requires 予約をお願いします in dialogue B. |
| Also allowed without a row: すみません, ありがとうございます, こんにちは, 日本語, 何時, もう一度. | Set phrases the list leaves out, or words built from pieces that are on it. |
| Names used: リー, まい, 佐藤, 田中, 中野. | Dialogues need names. They are not taught as vocabulary. |
| The pilot meets about 32 to 34 new words on average, not 36. | Our simulation of 14 sessions, 55 to 70% of first tries right, 25 s per new prompt, gives means of 31.9 and 34.4. The 3-minute stop costs a few words, as the spec expected. At 35 s it is 29 to 31. |
| A year brings about 565 to 900 words, not 575 to 940. | Simulated means at 12 s and 8 s per review. `npm run test:sim` prints them. |
| A 7-day absence clears within 3 days early on, but takes longer late in the year. | Simulated: 2 to 3 study days after day 60, 5 to 10 after day 180, 11 to 21 after day 330. The queue is several times larger by then. The rule itself is unchanged. |
| Slow reviews alone do not stop new prompts. The queue must also be over 9 minutes. | Rule 4 multiplies cards by seconds. The master prompt confirms this reading. |
| Sentences keep `origin: "ai"` and the mark after the second-model review. | A model is not a native speaker. |
| The second reviewer is Sonnet 5.6, and each verdict belongs to one exact text. | The course was written by Opus 5.6, which cannot review itself. A later change needs a new verdict. |
| The example field allows "tatoeba", but every sentence was written by Claude. | Each one had to use only taught grammar and listed words. The source field says so. |

## Session

| Decision | Reason |
|---|---|
| A card that is open when its block ends gets up to one more minute, then closes without a grade. Reviews can so last 10 minutes and new prompts 4. | Cutting a card in the middle of an answer loses the answer. No other card opens. The 30-minute stop still holds. |
| Time counts only while Mimi is on screen. One step of the clock adds at most 5 seconds. | A locked phone or a call is not study time. So 30 minutes in the app can be longer by the wall clock. |
| If the dialogue steps end early, the learner stays with the dialogue until 10 minutes are over. | The spec protects the ten minutes. |
| An unfinished dialogue may use the practice time, up to minute 28. After that it counts as not completed and the same day comes back. | The dialogue is protected and the 30 minutes are a hard stop. An incomplete dialogue must not count. |
| An interrupted session can be resumed until 4 a.m. Then it closes as partial and keeps its grades. | One session per study day. No answer is lost. |
| "Completed" means that the dialogue is done and the finish block was reached. | The spec does not define it. |
| One session per study day. | Reviews are planned by day. |
| Practice rotates by session number: pairs, dictation, shadowing. | A missed day then skips no task. |
| The second ear task differs from the day's main task and is never shadowing. | It is an ear task, and doing the same thing twice is less useful. |
| Early dictation never uses today's dialogue before it was heard, or a sentence with one of today's new words. | It would give the answer away. |
| First answers to questions, gaps and pairs count. Later tries do not. | A second try measures memory of the correction. |
| After 14 completed sessions the dialogues start again as review. | There is no other content, and tests A and B must stay unseen. |

## Cards and scheduling

| Decision | Reason |
|---|---|
| A word heard correctly on day 0 is left out completely: no listening, reading or speaking card. | The spec leaves it out of new prompts, and reading unlocks only after a listening card. So reading of these words is never trained or measured. |
| The first new word is shown second in the new block. | "At least one new word" would otherwise fall to the 3-minute stop. |
| Word order: today's dialogue, the following ones, then the rest. | The spec says next dialogue first. |
| "On a later day" means a later study day, for the pass and for the unlock. | It gives the days of the worked example. |
| A waiting sibling does not count in the 9 minutes. | It cannot be shown today. |
| 8 seconds per review until ten valid timings exist. The first showing of a card is not a timing. | The master prompt sets 8 seconds. A first showing includes reading the explanation. |
| 40 seconds per new prompt, for the estimate only. | No figure in the spec. It was 30 before listening cards were typed. |
| Listening cards are typed first, then the learner chooses the meaning among four. Only the meaning is graded, and Mimi grades it. | The owner asked for typing on 2026-12-26, and on 2026-12-28 for Mimi to mark the meaning instead of the learner. |
| The three wrong meanings come from words of the same kind, first from words that sound alike. Meanings that overlap are never offered together. "I don't know" counts as missed. | A choice must test the word. Guessing is right one time in four, so choosing is easier than recalling, and a few words will pass that would have failed before. |
| Kanji never appear among the choices. | The learner reads Chinese. |
| After speaking, the learner types the missing word into the model sentence, and Mimi marks that. The dictionary form and the polite form are both right. | Without a server the app cannot judge speech. It checks that the right word came to mind, not how it was said. For that there is still the recording beside the model. |
| Typing counts in the time per review. | It is real time from the nine minutes. The spec's formula then allows fewer new prompts: about 22 to 23 words in the pilot instead of 32 to 34, if a review takes 14 to 18 seconds. |
| On a listening card, another spelling of the same sound is right (べんきょお, ちづ). On a reading card it is wrong. | One checks the ear, the other the reading. |
| The word checks and the unseen dialogues are typed too. The typed text is stored beside the result and never decides it. | The owner asked for typing in all tests on 2026-12-26. The targets of section 10 are about understanding. |
| The dialogue lines are typed after the ten questions. | Before them, the lines could be replayed and the questions would become easier. |
| The word check says whether the typing and the meaning were right. On a miss it shows neither the right sounds nor the right meaning. | The owner asked on 2026-12-28 to be told in every test. Unknown words are taught later and must stay new. |
| The unseen dialogue marks each question and line too, without the right answer or the text. The pair test marks each word, which with two choices also tells the answer. | Same wish. **Cost:** hearing right or wrong on day 0 is some practice, and day 15 repeats the pair trials. So a small gain in the pairs can come from the test itself. The old silent test was the stricter measurement. |
| In the tests the meaning is now chosen among four. Answers from before 2026-12-28 were marked by the learner and stay as they are. | Nobody should have to repeat them. A day 0 word check that was half done holds both kinds, which makes its word score a little less exact. |
| An answer in a test is stored at once and then stays on screen until "Next". After a restart the next item comes. | An answer whose mark was seen must not be given twice. |
| The pair test keeps its two choices. | It measures whether two sounds are told apart, against guessing at half. Typing 160 words measures more than that contrast, could not be compared with the practice, and takes much longer. |
| Answers of a word check that was begun before typing existed stay as they are. Only typed words count in the typing row. | Nobody should have to repeat them. |
| "I can't tell" is stored as an empty answer and counts as not heard. Answers from before the change have none and are left out. | The share then stays honest. |
| Fuzz is off in `ts-fsrs`. | Results can be repeated and the worked example can be tested. |
| A card's date never runs backwards. | Flying west can put the phone a day behind the last review. |
| When no unseen word is left, the app says so. | The master prompt forbids inventing words. |
| A new install must finish the three in-app baseline tests. The paper test never blocks. | The day 15 comparison needs them. The app cannot check a paper test. |
| Day 15 counts from the first session, in calendar days, whatever the number of sessions. Sessions wait until its three parts are done. | The spec counts days for the pilot and sessions for dialogues. A session before the test would change the result. |

## Typed answers

| Decision | Reason |
|---|---|
| In dictation, わ for は, え for へ, お for を, じ/ぢ, ず/づ and another spelling of a long vowel are shown but not counted as wrong. | They sound the same. The ear was right. |
| A wrong reading can be typed again, but only the first answer is graded. | The schedule needs one grade per showing. |
| 家 also accepts うち. | An everyday reading that JMdict keeps as another entry. |

## Content

| Decision | Reason |
|---|---|
| JMdict and KANJIDIC2 are the snapshot of April 2021 (`jamdict-data` 1.5). | It comes as one fixed package, so the checks can be repeated. Corrections made since then are missing. |
| Loanwords without a language tag in JMdict are stored as English. | JMdict tags only the other languages. |
| Only the part of each dictionary that the course uses is in the repository. | The checks run without the full datasets, and less data is passed on. |
| The Cantonese field of 勉強 is left empty. | Unihan gives only koeng4 for 強, which is not the reading in this word. |
| Assumed as known: です, ます, ません, ました, は, も, の, を, が, と, か, ね, よ, から and まで for places and times, counters, をください. | "About 30% of N5" needs a concrete list. The content check rejects everything else before its lesson. |
| "Matched" tests A and B means: same number of lines, length within 10% in morae, same grammar, share of course words within 5 points. | The spec gives no numbers. |
| 39 of 40 pairs have the same pitch pattern. おばさん / おばあさん does not. | The spec names this pair. |
| 予約 has a shorter speaking model than its example sentence. | The worked example asks for 予約しました. |

## Voices and audio

| Decision | Reason |
|---|---|
| **No human has listened to the audio.** It was only measured. | None could, during the build. The iPhone checklist lists what to hear first. |
| Pitch accents were corrected from general knowledge, not checked by a native speaker. | The engine got some wrong. The spec leaves pitch unchecked. The recordings of people were compared with the same patterns by their pitch curves. |
| Three more voices speak only in the unseen dialogues. The test voice speaks only in the pair tests. | Neither kind of test should become easier through practice. |
| Until 29 December 2026 all voices were VOICEVOX voices of a bright, lively kind. Until 26 December 2026 they were VOICEVOX Nemo voices. | The owner found the first voices indifferent and picked "Bright" from samples. The sample had two voices, `f1` and `m1`. The others were chosen to match. |
| The owner's day 0 word check was begun with the old voices and ends with the new ones. | The word check asks for understanding, not for a voice. The pair test and the dialogue test are made with the new voices on both days. |
| Sentences rise and fall more than the engine's own melody in four of the voices, by 15%, and by 50% in the voice the owner wanted livelier. Pair words do not. | It sounds livelier. In the pairs the melody must not become a hint. |
| The test voice is female, like two of the training voices. | It is a different speaker. The test shows transfer to a new speaker, not to a new kind of voice. |
| The slow version is made by the engine for each line, 0.75×. | Slowing down a recording makes it sound worse. |
| The owner picked 波音リツ for all words, sentences and course dialogues that a woman says, "but a bit more enthusiastic" (28 December 2026). The melody of her sentences and words is stretched to 1.5 times the engine's own, less where that made her crack. Her pitch stays at about 240 Hz. | 猫使アル (until then half of the word check) cracks inside vowels. Her replacement 猫使ビィ did not, but at 380 Hz she sounded "like a 5-year old girl", and 春日部つむぎ, the other woman, spoke at 330 Hz. Of 19 other voice settings three were both adult and mostly free of cracks; the owner heard those three. Raising the pitch or using her second style, クイーン, would have made her sound younger or crack more. |
| Pair practice keeps four different speakers. The second woman there is 琴詠ニア. | Learning to hear a contrast carries over better when several people say it. The owner heard her as one of the three samples, and did not pick her for the words. She speaks nowhere else. |
| **77 of the 100 words are recordings of real people** (29 December 2026), 114 clips of a woman and a man from Kanji alive and a voice actor from Tofugu and WaniKani. Sentences, dialogues, pairs and 23 words are still VOICEVOX. | After four rounds of repairs the owner still heard 小さい as choppy, and asked whether to go on repairing or change the method. Our measurements did not predict what the owner hears, so more repairs would have been guesses. A recording of a person has no computer-made joins. |
| 37 of these words have two speakers, 40 have one. The words without a recording keep one woman's and one man's computer voice. | The spec wants several voices per word. A second clip with hiss, a non-standard melody or a computer voice was judged worse than one good clip. |
| Recordings are trimmed, evened in loudness (up to 1.2 LU quieter than the rest where a voice has high peaks), limited slowly and saved at 128 kbit/s. | They were compressed once already. A fast limiter would change the volume inside single pitch pulses. |
| Left out: 出かける from Kanji alive, 映画, 軽い and 待つ from WaniKani, one of two 毎朝 and one of two 一緒 from Kanji alive, 13 WaniKani clips with hiss, and every clip of WaniKani's second speaker. | Two speech recognisers took 出かける for 手がける. Three clips and 毎朝 have another melody than the one the app teaches. One 一緒 was taken for 一生. The second speaker has a Kansai accent. |
| The microphone is opened without echo cancelling. | Nothing plays during a recording, and on iOS 27.0 echo cancelling is reported to make later sounds crackle (WebKit bug 326286). Not tried on an iPhone. |
| Single words are said slower than the engine's normal pace, at 0.70 to 1.0×. Each is the cleanest of 8 to 57 takes that differ a little in speed and pitch, and at last resort in melody. The sentences of the woman's voice are chosen the same way at 0.92 to 1.0×. The men's sentences and all pair words are said once. | At normal speed a lone word lasts about half a second, and some came rough out of the engine. `tools/voice/takes.py` counts breaks inside vowels first. By that count the two words the owner named, 言う and 中, were the 2nd and 3rd worst of the first 200 recordings. The owner's day 0 word check mixes older and newer clips. |
| Day 0 and day 15 use the same 160 trials in the same order. | The comparison is then fair. |
| Sound effects are made in the phone, not played from files. The next word waits until they end, about half a second. | Nothing to download, and no effect ever covers a word. |
| Sounds play through an ordinary audio element, not live through Web Audio as the master prompt says. | On 2026-12-28 the owner heard every word turn gravelly after the first few, on the iPhone's own speaker. A recording of what the app handed over was clean for 24 plays in a row, so the fault is most likely in the phone's live sound path, which asks for sound in slices of under 3 ms. This was not reproduced on an iPhone. An element gets the whole sound in advance. |
| Each sound starts with a tenth of a second of silence. | A speaker that has to wake up must not swallow the first consonant. |
| A sound pauses when the phone locks, and an idle player is emptied. | The lock screen may show "Mimi", but never a word. |
| Sound plays although the mute switch is on. | Without sound there is no lesson. |

## Pictures and effects

| Decision | Reason |
|---|---|
| Right and wrong answers get a sound and an animation, and there are many more pictures. | The owner asked for it on 2026-12-26. It loosens the master prompt's restrained design. Colours, type and layout stay. |
| Right is a 花丸, the flower Japanese teachers draw on good work. Wrong is one low tone and a ring, not a buzzer. | A miss is normal here and drives the schedule, so it should not feel like a punishment. |
| Characters show each question and react to each answer. The four people have the voices they have in the dialogues, and a rabbit has the voice of the tests. | The owner asked for characters on 2026-12-28. Who speaks depends on the recording or on the number of the item, never on the answer. Before the answer every face is neutral. |
| A word's picture appears only together with its meaning. | Before that it would give the answer away. |
| A scene shows only what the line above the dialogue already says, such as a hotel desk. | The questions ask about the rest. |
| The 14-day path counts finished sessions, not right answers, and nothing is lost by missing a day. | Points and streaks would reward easy answers. |
| Effects can be switched off in Settings. "Reduce Motion" on the phone removes the movement. | Not everyone wants them, or can bear them. |

## Mimi's keyboard

| Decision | Reason |
|---|---|
| Mimi has its own romaji keyboard with a row of suggestions. The iPhone's keyboard is one key or one switch in Settings away. | The owner asked for it on 2026-12-27, with Duolingo as the model. |
| The letters stand as on the iPhone: ten, nine and seven keys, with delete at the right. ん ("nn") and ー are in the bottom row beside the space bar. | The owner asked for a normal QWERTY layout on 2026-12-28. Without its own key, ん before a vowel (きんえん) could not be told from な, に, ぬ, ね, の. |
| While a word is tested, the row shows only what was typed, in hiragana and katakana. | The learner reads Chinese. 予約 in the row would give away the meaning on a listening card and confirm the reading on a reading card. |
| Kanji are suggested only in dictation, and only for a dialogue that was already read in kanji. | There they give nothing away. The answer is still checked by the kana that were typed. |
| A suggestion never adds a long vowel, a small っ or a better spelling. | It would say what was misheard. |
| The kanji come from the words and sentences of the course, not from a dictionary. | A phone's dictionary is large, and the learner only types course words. A missing suggestion can hint at a mistake in dictation. That is accepted, because dictation is practice and never graded. |
| Deleting a kanji that was just chosen first turns it back into kana. | Half a word has no reading to check. |

## App and data

| Decision | Reason |
|---|---|
| A Safari tab creates no database and downloads nothing. | Progress can then never split. |
| The backup also holds test results, the open session and reported items. | The master prompt asks for it. |
| Restore replaces everything. A safety copy is kept inside the app, but there is no screen to bring it back. | The copy protects against a failed restore. A screen for it was not asked for. |
| The backup reminder appears when the last backup is 7 days old, or after 2 sessions without one. "Later" hides it until the next day. | The spec gives 7 days, but no rule for a learner who never made a backup. |
| Recordings stay in memory, last at most 30 seconds and disappear on the next line. | The master prompt asks to discard them. |
| The median session length uses the app's own clock. | The app cannot see the wall clock time a learner meant to spend. |
| The screen stays on during a session or a test, where the phone allows it. | Listening needs no touch, so the phone would lock halfway. Low power mode can refuse it, so the checklist also sets Auto-Lock to 5 minutes. |
| Hosted on GitHub Pages in a public repository. | The owner chose it on 2026-12-26. Updates can then be published without the owner uploading files. |
