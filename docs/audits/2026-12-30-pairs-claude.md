# New voices for the sound pairs: Claude critic

2026-12-30. Brief: [CRITIC.md](../CRITIC.md). The critic could not listen and had no iPhone.

## Round 1, commit c693ed4: "ship after fixes"

| Finding | What was done |
|---|---|
| ビール of the test was still only 0.38 to 0.4 s long | A minimum length per word, slower takes. Now 0.56 s |
| かこ (`f2`), ラマ (`held`) and バス (`m1`) were cut off in the middle of a sound | `cutOff` in `tools/voice/verify.ts` refuses this. New takes |
| A click in いった (`f1`), a hum in きねん (`f1`) | `click` refuses the first. New takes for both |
| The き of きて and きた is voiceless in some voices | Takes with a voiced き are preferred. The rest is a known limit |
| `f2` and `m1` are duller than the old practice voices | Twelve other voices were tried, none was clearer. Known limit |
| The report's sentence on melody was not true, some words climb | Median named as such, climbing takes are avoided, wording corrected |
| The recognisers had heard the source files. As MP3 two words turned into another word | The finished MP3 of every pair word is heard now, and dozens of takes that failed this were dropped |
| ＡＴＭ (Li) cut off at its end, 七時に起きます and line 1 of dialogue 3 at their start | Fade added to the first, new takes for the others |
| Day 15 is a little harder than day 0 | Known limit |
| The notices did not name the sound pairs, and STATUS.md spoke of the live site too early | Corrected |

After these fixes Claude (the builder) also found that てんき and でんき of the test had become too alike, 15 ms apart. The choice now prefers clear differences.
Every pair of the test is at least 2.3 times above its limit.
