# Critic round 3 (Codex), commit 155f0f2, a narrow re-check

Codex CLI, model gpt-6.3-astra, effort high, 2026-12-29, 9 minutes, exit code 0. **Verdict: do not ship.** An ordinary update from the live build kept a 50-answer and a 60-answer word check in its test with a simulated database. 489 of 489 tests passed there too. It could not listen and had no iPhone. Condensed; the full answer is on the owner's computer.

| Finding | What was done |
|---|---|
| **Blocker.** Two open windows can show verdicts for answers that are never stored, overwrite a typed word, or store a pair result that disagrees with its trial. A failed read opens a second test | Only one window can write: the last one opened takes a browser lock, the other shows "Mimi is open in another window". What is stored wins also for typed words. After each write the app takes what is really stored. No test opens when the disk cannot be read |
| **Blocker.** Restore compares keys and not answers, a stale window exports an old backup, and an answer can slip in during a restore | Answers are compared by value. The other two needed a second window |
| **Blocker.** The word check says "That's what was said" for ち instead of ティ | Everywhere: "Close enough: here the sound is ティ, not ち" |
| **Blocker.** Going on after a failed sound counts as a listen that happened | Counted apart. The screens and the results say how often it was really heard |
| **Blocker.** "Ready offline" can stay after a damaged file was thrown away | Taken back at once, then checked again, also without a connection |
| Major. A recognition record without content is accepted. Words without a hiss are not checked for dullness | Both refused now. Words without a hiss have a lower limit, because every made voice has little there |
| Major. QA report with empty fields, 0.75× in SPEC and TRACEABILITY | Corrected |
| "I can't tell" has no lasting sign on listening cards | It has one |
| A started download counts as a backup for 7 days | Mimi asks again the next day |

Accepted by Codex as they are: other voices in the unseen dialogues, the fixed sides of the pair test, the way old marks are kept.

**For someone in the middle of the word check on build c126ee8209e1:** that build keeps a typed word only on the screen until its meaning is chosen. Closing it between the two asks for that one word again.
