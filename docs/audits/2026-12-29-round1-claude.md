# Critic round 1 (Claude), build c126ee8209e1, commit 7a34fed

**Verdict: ship after fixes.** Two blockers: a restore can silently wipe the day 0 answers the owner is collecting now, and faces do not fit the voices in every typed sentence. Computer-voice choice was out of scope.

"Ran" means used in Chrome at iPhone size on `/tmp/live-c126`, or the repository's own functions run on that `course.json`. Scripts and pictures: `/tmp/critic/`, `/tmp/critic/shots/`.

## Findings

### 1. Restoring an older backup silently deletes day 0 answers
- **Severity:** blocker (loses progress, at the stage the owner is in)
- **What the learner meets:** The restore sheet compares sessions, cards, reviews and sound pair trials. During the word check all four are 0 in the file and 0 on the phone, so it looks as if nothing can be lost. The line "The file has less than this iPhone does now" does not appear. Test answers are never mentioned.
- **Where:** `src/screens/settings/RestoreSheet.tsx`, `rows` and `less`. Picture `c-restore.png`.
- **How you know:** Ran. Backed up with 5 words answered, went on to 60, restored. The sheet showed 0/0 four times, and 5 answers were left. The second step does say that everything is replaced. A safety copy is written, but no screen can bring it back (`db.ts`, `snapshots()`; the QA report admits this).
- **Smallest fix:** Add a row "Test answers" (count of `results` plus typed lines over all assessments) to the table and to `less`.

### 2. The face does not fit the voice when sentences are typed
- **Severity:** blocker (the owner asked for characters; the brief says they must fit the voice)
- **What the learner meets:** The first dictation line is Tanaka, a woman, but Li's face "says" it. The next is Li's line with Tanaka's face. In the day 0 dialogue test, line 4 is the woman's, shown with the face of Sato, a man.
- **Where:** `practice.tsx:105` and `DialogueTest.tsx:59` and `:67` use `someone(n)`, a fixed rotation, instead of the speaker. `cards.tsx:140` and `:200` do the same on reading and speaking cards, where the face then sits beside a recorded voice.
- **How you know:** Ran and saw it (`B-dictation.png`, `b-line3.png`). I compared all 54 dialogue lines with the audio manifest: 20 get a face of the other sex. In dialogues 1 and 6 it is 6 of 8 each. All example sentences are one woman's voice, so men's faces also appear there in early dictation.
- **Smallest fix:** Take the face from the line's speaker in dialogues, and from the clip's voice elsewhere. Add faces for `ta1`, `ta2`, `ta3`. Use the rabbit only where nobody speaks.

### 3. "ATM" is marked wrong however a normal person types it
- **Severity:** major (a right answer marked wrong, also in the day 0 check)
- **What the learner meets:** They hear エーティーエム and type `atm`. The field shows あtm and Mimi says "That's not quite what was said." `eetiiemu` and `e-ti-emu` also fail, because `ti` becomes ち. Only `thi` or `texi` works, and nothing says so.
- **Where:** `src/lib/kana.ts` (`ti` → ち), `src/lib/answer.ts`. Word w018, the first line of dialogue 2 in dictation, and the speaking card.
- **How you know:** Ran in the word check (`05type0.png`, `06mean0.png`) and on a speaking card, where `eetiiemu` was stored as "again", so the schedule is hurt. The dictation result comes from the marking function.
- **Smallest fix:** For this word accept `atm`, full-width ＡＴＭ, and ち in place of ティ, in all three checks.

### 4. The dictionary form of する words is marked wrong
- **Severity:** major (right word marked wrong, card reset, and the documents say otherwise)
- **What the learner meets:** The card says "Use the word for study" and asks "Which word did you use here?" They type `benkyousuru` and get "Not quite. The word is べんきょうします." For 泳ぐ, `oyogu` is accepted as "Right word".
- **Where:** `src/lib/missing.ts`, `checkMissing` and `polite`. These entries have no `forms`. Affects 勉強, 予約, 電話, 練習, 結婚. `docs/DECISIONS.md` says the dictionary form and the polite form are both right.
- **How you know:** Ran on screen for 勉強 and 電話, both stored as "again" (`say-sayres1.png`, `say-sayres2.png`). The other three failed in the function. わかった for わかりました also fails.
- **Smallest fix:** If the entry's part of speech includes する, also accept the reading plus する, します, して, した, している.

### 5. One lucky guess on day 0 removes a word from the course for good
- **Severity:** major
- **What the learner meets:** They tap "I can't tell", guess the meaning (one in four), and hear "Right!". That word never gets a listening, reading or speaking card, and the day 15 word check leaves it out. Mimi has just recorded that they could not hear it. Knowing a word by ear also means its kanji reading is never trained, which is the likely gap for a Chinese reader. No screen says this.
- **Where:** `WordTest.tsx` (`results = code === 2`, typing ignored), `scheduler.ts` `heardOnDayZero` and `unseenWords`, `measures.ts` `wordsMet`.
- **How you know:** Ran. In the app, 家 with "I can't tell" and the right choice was stored as `true`. `heardOnDayZero` returned 小さい for the same kind of record. The rest is read in the code. The documents admit the missing cards, not the combination with a guess.
- **Smallest fix:** Count a word as heard only if the typing was right too, when typing exists. That needs no new answers from the owner. Better: open the reading card for words known by ear.

### 6. The test gives an untrue reason for hiding its answers
- **Severity:** major (untrue on screen, though harmless to progress)
- **What the learner meets:** "The right answer and the transcript stay hidden, so that day 15 stays a fair comparison", and at the end "knowing the text would spoil the comparison on day 15". Day 15 uses another dialogue, so the text of the first one spoils nothing.
- **Where:** `DialogueTest.tsx:30`, `AssessmentScreen.tsx:102`. `DialogueTest.tsx` picks `tests.a` for day 0 and `tests.b` for day 15.
- **How you know:** Saw the first text on screen, read the rest in the code.
- **Smallest fix:** Show the transcript and the missed answers once the test is finished. Otherwise drop the reason.

### 7. A quick learner waits in front of a grey button
- **Severity:** major (likely new complaint; it is a deliberate rule of the spec)
- **What the learner meets:** When the dialogue steps are done early, only "Listen freely" is left and the button says "Continue in 9:30", counting down. Nothing there is answered or marked. Leaving means the session is not complete and the same dialogue comes back.
- **Where:** `dialogue.tsx` `StayView`, `session.ts` `leaveDialogue`. Picture `B-free.png`.
- **How you know:** Ran with a script that rushes, so 9:30 is extreme. I suspect several minutes on a second day, which has one listen, five gaps and eight lines to repeat.
- **Smallest fix:** Fill the wait with something marked, such as typing today's lines, or let the button go on to practice after one more full listen.

### 8. 兄 and 奥さん are taught without whose brother or wife
- **Severity:** minor (a teacher would object)
- **What the learner meets:** 兄 and お兄さん are both just "older brother", although dialogue 7 depends on the difference: Mai says 兄 for her own, Li says お兄さん for hers. 奥さん is just "wife", which invites 私の奥さん. Chinese 哥哥 makes no such difference.
- **Where:** `content/source/words.ts` w091 and w100 (no Chinese note), `content/source/notes.ts` お兄さん, grammar note of `d7`.
- **How you know:** Read, and checked in the built `course.json`.
- **Smallest fix:** "older brother (my own)", "older brother (someone else's, or to his face)", "wife (someone else's)", plus one line in the notes.

### 9. Some meanings and Chinese readings mislead
- **Severity:** minor
- **What the learner meets:**
  - ある is "to be, to exist" with no word that it is for things. いる says "of animate objects".
  - 軽い is only "light", which also means a lamp.
  - ATM is offered as "automated teller machine", while the sentences say "cash machine".
  - 行く lists háng, héng, xíng. 重い lists chóng first, though its own note says that reading is a different idea.
  - 電話 shows waa6 beside a note that says waa2.
- **Where:** `content/source/words.ts` w018, w019, w033, and the readings built for w015, w073, w075.
- **How you know:** Ran a listing of the built course.
- **Smallest fix:** "to be, to exist (things)", "light (not heavy)", "cash machine, ATM". Pick one Chinese reading per word by hand.

### 10. Two open windows overwrite each other's test answers
- **Severity:** minor (unlikely with one Home Screen icon)
- **What the learner meets:** Answers given in one window vanish when an older window saves its next answer.
- **Where:** `store.ts` `saveAssessment` writes the whole record from memory.
- **How you know:** Ran. One window went from 20 to 24 answers. The older window then answered two, and 22 were left.
- **Smallest fix:** Merge with the stored record in the same transaction.

### 11. The QA report misstates the live check
- **Severity:** minor (untrue, but only in a document)
- **What the learner meets:** Nothing. The report says "1000 of 1000 files identical, 999 of 999 stored".
- **Where:** `docs/QA-REPORT.md:33` against `evidence/logs/live-site.log`, which says 960 files and 959 stored.
- **How you know:** Read the log. The app also showed 959, and the folder holds 961 files including `.nojekyll`.
- **Smallest fix:** Correct the numbers.

## Checked and found sound
- First start, sound check, word check with Mimi's keyboard, the typed lines of the dialogue test. The listening part was started but skipped ahead.
- A full second-day session to "Done". A first-day session as far as "Kanji and notes".
- Every answered item I met gave a verdict. None asked the learner to mark themselves. Repeating lines aloud has no verdict.
- About 100 romaji spellings of heard words: Hepburn and keyboard styles, long vowels as oo/ou/ー, づ/ず, じ/ぢ, ゆう for 言う. In sentences, わ/は, え/へ and お/を pass. Missing long vowels, small っ and voicing are caught.
- All 100 sets of day 0 choices: no second right answer.
- All sentences, dialogues, questions, gaps, grammar and Chinese notes, read line by line: no wrong sentence found, politeness consistent.
- The 14-day path simulated with two missed days and 0, 45, 75 or 95 words known: nothing sticks, day 15 opens.
- Word check at 320×568 and 375×667: no sideways scroll, and the keyboard does not cover the field.
- The live address serves this build. The word recordings' ShareAlike 4.0 licence matches the credit. No paid service in the build.

## Could not check
- **Sound.** I cannot hear. I only measured. The 114 recordings reach about 10 to 13 kHz and are level with each other. The weakest above 8 kHz are 海 and 弱い by the Kanji alive man (−52 and −41 dB, median for him −32). Quiet sounds like these explain part of that. Someone should listen to them for "underwater".
- Anything on a real iPhone: mute switch, lock and calls, safe areas, large text, Safari storage, real thumbs.
- An update in the middle of a test. I read the code and did not rerun the project's test.
- Full storage, the day 15 screens, and the final screens of a first-day session.
- Pitch accents, against a dictionary. The JMdict licence page was blocked, so its version number (3.0 in the credits) is unconfirmed.
