# Codex on the new sound pairs, 31 December 2026

Critic: Codex CLI 0.180.0-alpha.5.1, model gpt-6.3-astra, effort high, read-only, on the owner's computer, with the brief [CRITIC.md](../CRITIC.md). Commit ac15815 compared with 87cdb97. It was given the decoded sounds and the test logs. It ran after build `68236093a323` had gone online, because the owner had chosen to publish without it that once.

Verdict: **"ship after fixes"**, three blockers and three major points. It found the replacement complete, every hash right, no measured break in the new ビール of the test, and saved answers safe across the update. It could not hear anything, and it could not run the speech model, the recognisers or the browser tests again.

| Finding | Checked by the builder | What was done |
|---|---|---|
| **Blocker.** The report counted 319 of 400 pair words as recognised exactly. With long vowels it is 287. The check trusted a field that `listen.py` had written instead of reading the transcripts. In all voices SenseVoice wrote 5 for 号 | True, same numbers | `tools/voice/heard.ts` reads the transcripts itself, long vowels included, and refuses a word when the other word of its pair was written, unless a reason is given. That is so for 号 only. The report has the right count and calls it evidence, not proof |
| **Blocker.** Practice voices have much less high sound than before, `m1` and `f2` most, also in ビール. The check for a hiss missed katakana | True, same numbers within 0.5 dB | `f1`, `f2` and `m1` are lifted to the level of recorded people (`BRIGHT` in `tools/voice/plan.ts`). The check knows katakana. A comparison on the owner's speaker is still open |
| **Major.** The check of the trained difference can measure the wrong part of a word: たく from `m1` | True. The same kind of fault was then found in な and ら | The start of the voice is looked for in the first syllable, な and ら at the start of a word are measured there. Five practice pairs only seemed to pass and have new takes. A dragged ending still passes as a long vowel. The report says so, and a test keeps it in mind: the recognisers must write the word |
| **Major.** The check for a last tick depends on where its steps begin | True | Every beginning is tried, more than half must agree. A test adds silence before the word |
| **Blocker.** The report spoke of the candidate as online, and named a comparison without its commit | True at that commit. The live check was added in aad9e01 | The report starts with what is online and what is not. The other two statements are corrected |
| **Major.** The update test did not prove which sound was played | True | It checks the running version, the file that was asked for, the hash of its bytes, and the stored trials |

The details that would give away answers of the pair test are left out here.
