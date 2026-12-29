# Critic round 2 (Claude), build 23972431034b, commit cd7af12

**Verdict: ship after fixes.** One blocker, a one-line fix: Mimi tells the learner that ち and ティ sound the same. The update from the live build did not lose or change any stored day 0 answer in my run.

"Ran" means used in Chrome with the built site in `/tmp/audit2/dist`, or the repository's own functions run on its `course.json`. Scripts and pictures are in `/tmp/critic2/` and `/tmp/critic2/shots/`. I did not judge single clips, as asked.

## The 11 findings of round 1

| # | Finding | Now | How I know |
|---|---|---|---|
| 1 | Restore hides lost test answers | Fixed. The sheet has a row "Test answers", and it counts for the warning | Row seen (22 / 22). Warning read in the code, not triggered |
| 2 | Faces do not fit voices | Fixed. All 74 dialogue lines resolve to their own speaker, and the test people have faces | Ran, and looked at the screens |
| 3 | ATM marked wrong | Fixed for `atm`, `ATM`, full width, `eetiiemu`, `e-ti-emu`. It brought in finding 1 below | Ran the marking function |
| 4 | する words marked wrong | Fixed for 仕事, 勉強, 予約, 電話, 練習, 結婚, and for past and て forms of the verbs | Ran the marking function |
| 5 | A lucky guess removes a word | Fixed. The sound must be typed right too. A word that passes both still never gets a reading card, and no screen says so. `DECISIONS.md` admits it | Ran the function on stored answers |
| 6 | Untrue reason for hiding answers | Fixed. The whole conversation is shown after the last test. It brought in finding 2 below | Ran to the last screen |
| 7 | Ten-minute wait | Stays, a rule of the spec | Not judged |
| 8 | 兄 and 奥さん | Fixed | Built course |
| 9 | Misleading meanings and Chinese readings | Fixed | Built course |
| 10 | Two windows overwrite each other | Fixed. Nothing was lost with two windows open | Ran |
| 11 | QA report misstates the live check | Not fixed, see finding 6 | Read |

## Findings

### 1. Mimi says that ち sounds the same as ティ
- **Severity:** blocker (teaches something wrong about sound, in a listening course)
- **What the learner meets:** They type `e-ti-emu` for ATM. It is accepted, which is right, but the message is "You heard it right. It sounds the same, but here it is written ティ, not ち." They do not sound the same.
- **Where:** `src/lib/answer.ts:82` (`explain`), reached through the new `てぃ`/`ち` rule in `sameSound`. Shown on the listening card of ＡＴＭ and in dictation of dialogue 2, line 1. The day 0 word check does not show this message.
- **How you know:** Ran the marking function and got this text. Read in `cards.tsx` and `practice.tsx` that it is shown.
- **Smallest fix:** For `てぃ`/`ち` and `でぃ`/`ぢ`, say "This is ティ, a t sound. In romaji, type thi." No change to the marking.

### 2. The right answer stands beside a red cross
- **Severity:** major (easy to read the right answer as the wrong one)
- **What the learner meets:** After the last test, a missed question reads "When did it happen? ✕ Yesterday", in red, then in grey "You chose “On Saturday”." Yesterday is the right answer.
- **Where:** `src/screens/assessment/AssessmentScreen.tsx`, `Conversation`. Picture `dlg-end-full-390x844.png`.
- **How you know:** Ran and saw it.
- **Smallest fix:** Always show the right answer with the green check. Put the red cross on the line "You chose …".

### 3. A repeat at the end no longer says that it is a repeat
- **Severity:** minor
- **What the learner meets:** The new typing step of a repeated listening card looks like a new card. "Once more. This does not change the schedule." is hidden while Mimi's keyboard is open, and appears only on the next screen.
- **Where:** `src/styles/session.css:70` (`.kb .once-more { display: none }`) with `cards.tsx`, `EarCard`. Pictures `c-again-FinishListen*.png`, where there is room for the line even at 375×667.
- **How you know:** Ran and saw it, then read the rule.
- **Smallest fix:** Hide it only with `.tight`, not with `.kb`.

### 4. The result of the gaps is missing on Today
- **Severity:** minor
- **What the learner meets:** On the second day of a dialogue the finish screen says "Dialogue 1: 4 of 5 gaps right". After Done, the same list on Today has no dialogue line.
- **Where:** `src/screens/today/TodayScreen.tsx`, `Done`: it prints `s.questions` but not the new `s.gaps`. `gaps` is stored and read nowhere.
- **How you know:** Ran a second-day session. The stored session had `gaps: 4 of 5`.
- **Smallest fix:** Add the same row for `s.gaps`.

### 5. The conversation of the test can be read only once
- **Severity:** minor
- **What the learner meets:** "After the last test, you can read the whole conversation and the right answers" is true until they press Back to Today. I found no way back to it, and nothing warns them.
- **Where:** `AssessmentScreen.tsx`, `Finished`, reached only straight after the last test.
- **How you know:** Read. On screen, Today then offers only the session.
- **Smallest fix:** Add "You see this once" to the text, or a link in Progress.

### 6. The QA report still describes the live build
- **Severity:** minor now, but untrue if published like this
- **What the learner meets:** Nothing in the app. The report names build `c126ee8209e1`, says sentences are unchanged and every automatic check passes, and still says "1000 of 1000 files identical, 999 of 999 stored". The log says 960 and 959.
- **Where:** `docs/QA-REPORT.md`, the first paragraph and the row "Live address". `STATUS.md:6` also names the old build.
- **How you know:** Read, against `evidence/logs/live-site.log` and `evidence/audio/report.json`, which still lists failures for clips now being replaced.
- **Smallest fix:** Rewrite both after the last build and its checks, with the numbers from the logs.

## Checked and found sound
- **The update in the middle of day 0.** I began the word check on the copy of the live site with four answers (typed right, "I can't tell", typed wrong, "I don't know") and closed it on the fifth word before its meaning. After the update the stored record was identical, and it went on at word 5. The order of the words stayed the same to the end.
- In the new version a word closed after Check comes back at its meaning, with what was typed.
- The two test dialogues have the same questions, options, answers and lines as in the live build. Stored choices keep their meaning although the options are now shuffled.
- The database after the update passes the check that a restored backup must pass. A backup saved in Settings was read again by the restore sheet.
- The dialogue test to its last screen, a first session, a second-day session and a sixth session with shadowing of an earlier dialogue, all to Done. No page errors.
- In real time over four words, an effect never sounded together with speech, also after a replay.
- Marking: every sentence and word accepts itself, with and without spaces. Leaving out any one sound was never accepted. No reading of one course word passes for another. ō, おお and おう pass where they should.
- All 100 sets of day 0 choices: no second right answer.
- Pair tests: 160 different items on both days, in different orders.
- Recording: the model, Loop and 0.75× are switched off while the learner records.
- Every sound that the course names is in the manifest. The credits name the new voices, and the licence texts open inside the app.
- Screens at 390×844 and 375×667: no clipped text or overlap that stays. The flower covers part of a short verdict for about a second.

## Could not check
- Sound. I cannot hear. I did not measure the clips.
- A real iPhone: the update there, share sheet, mute switch, lock, safe areas, large text, the phone's own keyboard.
- Full storage, a sound that fails to load, the day 15 screens, and the 14-day path. I did not run them.
- Speaking and reading cards on screen beyond the ones in the sixth session. The marking of speaking cards was run as a function only.
- The end of the two-minute finish block with many repeats, which now take longer because they are typed.
- A native speaker's view of the sentences.
