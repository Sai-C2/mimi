# Critic round 4 (Codex), commit 842c85e, a narrow re-check

Codex CLI, model gpt-6.3-astra, effort high, 2026-12-29, 5 minutes, exit code 0. **Verdict: ship after fixes.** It loaded the live build and this one against the same simulated database: with 50, 60 and 99 finished words, order, results, choices and typed answers stayed exactly the same. 495 of 495 tests passed there. It could not listen and had no iPhone.

| Finding | What was done |
|---|---|
| **Blocker.** A save that seems to fail may have been stored. A retry with another answer then got a verdict for an answer that was never kept | The stored answer is compared first. Another answer gets no verdict: Mimi says that the first one counts and goes on from there. The same in listening cards. A trial is not stored twice |
| **Blocker.** "Right after two listens" stands beside "you heard this conversation 0 of 2 times" | The first sentence no longer names two listens when one was skipped, nor does the page before the questions |
| **Blocker.** A late answer from before a file was thrown away brings "Ready offline" back. The text blames the iPhone for removing files | Such an answer is ignored and asked again. The text now says "missing or damaged" |
| Major. A restore that is still running when a second window opens can erase an answer given there | A restore holds a lock, and a new window waits for its end. A window that lost its place restores nothing |
| Major. A restore treats finished and skipped listens as the same | Compared apart |
| Minor. A recognition record of spaces passes the voice check | Refused |
| Minor. The lower limit for dullness also applies to sentences without a hiss | Left as it is. Codex had no sign that a recording is dull |

The fixes made after this round were checked with new tests, the browser tests and the two update tests. No critic has read them.
