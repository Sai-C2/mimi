# Codex on the new sound pairs, 31 December 2026

Critic: Codex CLI 0.180.0-alpha.5.1, model gpt-6.3-astra, effort high, read-only, on the owner's computer, with the brief [CRITIC.md](../CRITIC.md). Commit ac15815 compared with 87cdb97. It was given the decoded sounds and the test logs. It ran after build `68236093a323` had gone online, because the owner had chosen to publish without it that once.

Verdict: **"ship after fixes"**, three blockers and three major points. It found the replacement complete, every hash right, no measured break in the new ビール of the test, and saved answers safe across the update. It could not hear anything, and it could not run the speech model, the recognisers or the browser tests again.

| Finding | Checked by the builder | What was done |
|---|---|---|
| **Blocker.** The report counted 319 of 400 pair words as recognised exactly. With long vowels it is 287. The check trusted a field that `listen.py` had written instead of reading the transcripts. In all voices SenseVoice wrote 5 for 号 | True, same numbers | `tools/voice/heard.ts` reads the transcripts itself, long vowels included, and refuses a word when the other word of its pair was written, unless a reason is given. That is so for 号 only. The report has the right count and calls it evidence, not proof |
| **Blocker.** Practice voices have much less high sound than before, `m1` and `f2` most, also in ビール. The check for a hiss missed katakana | True, same numbers within 0.5 dB | The voiced sounds of `f1`, `f2` and `m1` are lifted to about the level of recorded people (`BRIGHT` in `tools/voice/plan.ts`). The check knows katakana. A comparison on the owner's speaker is still open |
| **Major.** The check of the trained difference can measure the wrong part of a word: たく from `m1` | True. The same kind of fault was then found in な and ら | The start of the voice is looked for in the first syllable, な and ら at the start of a word are measured there. Five practice pairs only seemed to pass and have new takes. A dragged ending still passes as a long vowel. The report says so, and a test keeps it in mind: the recognisers must write the word |
| **Major.** The check for a last tick depends on where its steps begin | True | Every beginning is tried, more than half must agree. A test adds silence before the word |
| **Blocker.** The report spoke of the candidate as online, and named a comparison without its commit | True at that commit. The live check was added in aad9e01 | The report starts with what is online and what is not. The other two statements are corrected |
| **Major.** The update test did not prove which sound was played | True | It checks the running version, the file that was asked for, the hash of its bytes, and the stored trials |

## Both critics on the repair, commit dd9b2ff: "ship after fixes", twice

The Claude critic and Codex (same model and effort) worked apart and found the same first four faults. The last two are from Codex.

| Finding | What was done |
|---|---|
| **Blocker.** The lift made hisses of `f1` and `m1` sharper than in any recording of a person, チーズ from `f1` by 7 dB | A hiss is not lifted any more, and is turned down to -7 dB where it is sharper. `voice:verify` refuses more than -5.7 dB |
| **Blocker.** The stricter update test failed: it expected the stored trials in the order of answering. No answer was lost | Compared by their ids. It also listened to the wrong page for the files, and looked them up under a wrong name. It passes from both older builds |
| **Major.** ライト and ナイト from `m2` had a stop as long as a っ, and a recogniser heard one | New takes, also for `f2`. `voice:verify` refuses a stop over 130 ms that was heard as っ. That found パス and バス from `m2`, which have other takes now. かこ from `f1` had a stop of 135 ms and has one too, though no recogniser wrote っ in dd9b2ff |
| **Major.** Some logs in the commit were from the build before | All logs that the report names for this build were made again |
| **Major.** The check of な at the start of a word still took its measure of loudness from the whole word, so a softer ending changed the result | Only the first quarter of a second counts now, with a test. らん and なん from `f1` failed then and have other takes |
| **Major.** The transcripts of はら and わら counted as the same word, because the particle は is said わ | Single words are compared without the particles, in both programs, with a test. The notes that spoke of 来 where there is none are gone, and the count of notes is right |
| Codex also named what is left: `m1` is still weak above 8 kHz, and a long ending passes as a long vowel | Both are in the QA report. A stronger lift for `m1` made two words less clear and was dropped |
| **Minor.** "Not more than people" was not exact | Corrected |

## Both critics on commit 084d2c7: "ship" and "ship after fixes"

Claude: "ship", with two small steps back (the stop in ライト from `m2` is 120 ms where the live version has 55, and SenseVoice now writes only あ for あに from `f1`). Codex: "ship after fixes" and "better for the owner than live", with no sound that needs another take. The files for the site did not change after this look, only the checks and papers.

| Finding of Codex | What was done |
|---|---|
| **Major.** The first quarter of a second still depended on the ending, through the pitch of the whole word and the place where the word starts | The sound itself is cut after the first quarter of a second, before anything is measured, also for か and が. With a test. With 390 much changed endings no result moves. Of the 150 among them for な and ら, 46 did before. Every pair still passes |
| **Major.** Only one of the two recognisers was asked for a っ, and this page said that the check had found かこ | Both are asked, with a test. No word fails. The row above is corrected |
| **Minor.** "Sharper than any person's" is true for the measure used here. With another window ちず and しどう from `m1` and チーズ from `f1` are still a little above the sharpest recording | Said so here and in the QA report. The first two are as in the live version, the third is softer than there |

The details that would give away answers of the pair test are left out here.
