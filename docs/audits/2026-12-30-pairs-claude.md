# New voices for the sound pairs: Claude critic

2026-12-30. Brief: [CRITIC.md](../CRITIC.md). The critic could not listen and had no iPhone.

## Round 1, commit c693ed4: "ship after fixes"

| Finding | What was done |
|---|---|
| ビール of the test was still only 0.38 to 0.4 s long | A minimum length per word, slower takes. Now 0.59 s |
| かこ (`f2`), ラマ (`held`) and バス (`m1`) were cut off in the middle of a sound | `cutOff` in `tools/voice/verify.ts` refuses this. New takes |
| A click in いった (`f1`), a hum in きねん (`f1`) | `click` refuses the first. New takes for both |
| The き of きて and きた is voiceless in some voices | Takes with a voiced き are preferred. The rest is a known limit |
| `f2` and `m1` are duller than the old practice voices | Twelve other voices were tried, none was clearer. Known limit |
| The report's sentence on melody was not true, some words climb | Median named as such, climbing takes are avoided, wording corrected |
| The recognisers had heard the source files. As MP3 two words turned into another word | The finished MP3 of every pair word is heard now, and dozens of takes that failed this were dropped |
| ＡＴＭ (Li) cut off at its end, 七時に起きます and line 1 of dialogue 3 at their start | Fade added to the first, new takes for the others |
| Day 15 is a little harder than day 0 | Known limit |
| The notices did not name the sound pairs, and STATUS.md spoke of the live site too early | Corrected |

## Round 2, commit ec53cf7: "ship after fixes"

The critic heard every pair word again by machine and measured the finished files itself. No cut-off, click, wrong word or lost answer.

| Finding | What was done |
|---|---|
| In five pairs of the test one word was said up to 2.4 times slower than the other, so the pace gave the answer away | `paceGap` in `tools/voice/contrast.ts` measures this and `npm run voice:verify` refuses it. All pairs were chosen again, 151 new takes made. Now at most 1.27 times in the test and 1.65 in practice |
| ビール from `m1` was as short as the ビール the owner complained about (0.4 s), and many practice words are short | A new, slightly longer take (0.41 s). The rest is a known limit |
| `f1` is duller than before as well, and the report did not say so | Known limits name all three voices with numbers |
| "Day 15 can be a little harder" was no longer true | Replaced by the measured numbers |
| The melody figure hides differences at the start of voicing pairs | Said in Known limits, measured as `startsHigherSemitones`, and three such pairs are on the checklist |
| STATUS.md claimed too much for two screen sizes | Corrected |

## Round 3, commit a3c3194: "ship after fixes", no blocker

All five uneven pairs of the test are fixed, no other pair of the test got worse, and no clip is cut off or wrong.

| Finding | What was done |
|---|---|
| ここ and こうこう from `m2` were 1.86 times apart in pace, and the new check skipped them | The check compares them now, new take of こうこう. It says "not measured" for ご and ごう instead of 1 |
| きた and きて from `f1` ended in a lone pulse at full strength, perhaps heard as a tick | `lastPulse` in `tools/voice/dsp.ts` finds this and the build turns it down in きた. きて ends in several pulses and was left. It was in more clips than these, see round 4 |
| いた from `f1` had a long stop, close to いった | Another take |
| かじ, かんじ, カード, かった and きって of the test are shorter than in the old voice | They pass the limits. On the checklist |
| Four sentences in the QA report were not exact | Corrected |

## Round 4, commit a6a7320: "ship after fixes"

| Finding | What was done |
|---|---|
| Turning ticks down went too far back in three clips: きった (`m1`) lost most of its last vowel, しずか (Li) and one example a little | Only a single pulse is turned down now, at most the last 40 ms change. Several pulses in a row are a creaky vowel and stay. 10 pair words of practice and 4 other sounds are softened, no word of the pair test |

Nothing else was wrong. The builder compared the 14 softened clips with their versions before: no change earlier than 35 ms before the end. No critic has looked at this last fix.
