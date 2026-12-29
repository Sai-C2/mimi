# Critic round 5 (Codex), commit 29cde45, live as build 52ee3dd6be32

Codex CLI, model gpt-6.3-astra, effort high, 2026-12-29, 8 minutes, exit code 0. **Verdict: keep it live but fix soon.** Nothing newly broken in ordinary study with one window. A word check with 50 finished words on build c126ee8209e1 kept every answer in its test, and word 51 was saved after them. 498 of 498 tests passed there. It could not listen and had no iPhone.

Of the round 4 findings it calls fixed: a retry with another answer in the tests, pair trials, the wording after skipped listens, the comparison of listens in a restore, blank recognition records. Partly fixed: the three below.

| Finding | What was done |
|---|---|
| **Blocker, rare, needs two windows.** "Try again" during a restore leaves two windows that can write, and a restore in one can then erase an answer of the other | A start that lost its place never opens. Tried with real browser locks |
| Major. "Ready offline" stays while a damaged sound is being replaced | Taken back at the moment the file is thrown away |
| Major. Late news of a finished repair leaves Settings at 100% until Mimi is reopened | Such news makes Mimi ask how things are now |
| Minor. After a save that seems to fail, a corrected paper score is dropped without a word | The last score typed is kept |
| Minor. After such a save, another answer with the same mark is accepted (a wrong meaning, then "I don't know") | Left as it is. The mark and the schedule are the same, and only the first answer is stored |
