# Traceability

An audit of SPEC.md sections 1 to 8 and of the screens and release gates in [MASTER-PROMPT.md](MASTER-PROMPT.md). Done on 2026-12-26 by reading the code and the tests at commit `56e43ce`, plus screen changes that were in the working copy but not committed yet. The auditor ran only the simulation report (`npm run test:sim`). The gaps and the rows they touch were updated after the fixes and the final test run.

**States**

| State | Meaning |
|---|---|
| automated | A test or build check for it exists and was read. It does **not** say that the last run passed. |
| seen in screenshots | The auditor looked at the picture. Chrome at 390 × 844, with stand-in fonts, not an iPhone. |
| seen by reading | No test. The auditor read the file. |
| needs iPhone | Only the owner's phone can show it. |
| needs owner | A decision or an action of the owner is missing. |
| not done | Missing, or only partly there. The row says what. |

Short names: `year`, `session`, `check` and so on are `year.test.ts`, `session.test.ts`, `check.test.ts` in `tests/`. Names ending in `.e2e` are in `tests/e2e/`. `update.mjs` is `tests/offline/update.mjs`. Pictures are in `evidence/screens/`: `e2e/`, `session/` and `other/`.

## Open gaps, most serious first

Updated after the final test run. The numbers are kept, because the tables refer to them. Results are in [QA-REPORT.md](QA-REPORT.md).

1. **Nothing has been run on an iPhone.** All nine iPhone rows are open.
2. **No person has listened to all the clips** (`npm run voice:verify` counts them), and no native speaker has checked a sentence.
3. The site is on GitHub Pages at <https://sai-c2.github.io/mimi/> since 2026-12-26. Closed for the build of that day: `evidence/logs/live-site.log`. The number of files changes with each build, so it is not repeated here. The last line of `npm run build` prints it.
4. Closed. The logs of the final run are in `evidence/logs/`.
5. Closed. Every changed item has a new verdict and no fix is open.
6. **Reviews can last 10 minutes and new prompts 4**, not 9 and 3, because an open card gets one more minute. The year test accepts these longer limits.
7. **"Median session length 30 minutes or less" cannot be missed.** The app stops at 30 minutes of its own clock and measures with that clock. Only the owner's wall clock can test it.
8. Closed. `final.e2e` runs the three day 15 tests in the browser.
9. The unseen dialogues play sound only, and show no "not checked by a native speaker" mark.
10. **No "this looks wrong" button** on shadowing lines and in the tests. Reports on questions, gaps and pairs are logged, but only cards are suspended.
11. Closed. `tests/app/backup-nudge.test.ts` covers the weekly reminder.
12. The safety copies made before a restore or a schema change cannot be brought back from any screen.
13. Closed. The roleplay button is also on Today after the session has ended.
14. Closed. The QA report is written.
15. Smaller: speaking results are counted but not shown in Progress. Dictation results are not stored. The loop button and the colour contrast have no automated test. The code has no licence file.

## 1. Purpose

| Requirement | Where | Evidence | State |
|---|---|---|---|
| No level promise, no "N5 ready" | screens | None found | seen by reading |
| English app, Chinese notes where they help | `screens/session/parts`, `content/source/words` | `check` (relation, readings), `session/ear-*` | automated |
| Kanji never does the work | `screens/session` | Row "Kanji hidden" in section 8 | automated |

## 2. Daily session

| Requirement | Where | Evidence | State |
|---|---|---|---|
| 30 minutes, hard stop | `lib/session` | `session` (closes at thirty minutes), `year` | automated |
| Reviews stop at 9 minutes | `lib/session` | `session` (grace up to 10:00) | not done as written, gap 6 |
| Unused time: second ear task, then an earlier dialogue | `lib/session` | `session`, `session/replay` | automated |
| New prompts stop at 3 minutes | `lib/session` | `session` (grace up to 4:00) | not done as written, gap 6 |
| New prompts skipped with a backlog | `lib/scheduler` | `scheduler`, `year`, `other/390/today-paused` | automated |
| Dialogue protected, at least 10 minutes | `lib/session` | `session`, `session-a.e2e` | automated |
| One task: pairs, dictation, shadowing in turn | `lib/session` | `session` (rotates practice) | automated |
| Finish: misses once more, no schedule change | `lib/session` | `session` (without a second grade), `session/ear-reask` | automated |
| Finish: saves and shows tomorrow's load | `screens/session/Summary`, `lib/scheduler` | `scheduler` (estimates tomorrow), `e2e/a-summary` | automated |
| Two sessions per dialogue, by completed session | `lib/journey` | `session` (across sessions) | automated |
| Day A order | `lib/session`, `screens/session/dialogue` | `session` (exact step order), `session-a.e2e` | automated |
| Day B: listen, 5 gaps with audio, shadowing | same | `session-b.e2e`, `check` | automated |
| "Talk to Claude" prompt with all rules, copied by hand | `lib/roleplay`, `screens/session/Summary` | `evidence` (roleplay prompt) | automated |
| ... and outside the 30 minutes | `screens/session/Summary` | `e2e/a-summary`, `e2e/a-today-done` | seen in screenshots |
| No API key | whole source | Searched, none found. The page policy allows only its own site | automated (`gate.e2e`) |

## 3. Cards and scheduling

| Requirement | Where | Evidence | State |
|---|---|---|---|
| Listening card: audio only, typed as heard, meaning chosen among four and marked by the app | `screens/session/cards`, `lib/choices` | `choices`, `session-a.e2e`, `e2e/a-ear-type` | automated |
| Reading card: kanji, typed, exact match | `screens/session/cards`, `lib/answer` | `typed`, `typed.e2e` | automated |
| Speaking card: meaning and situation, model and mark after the attempt | `screens/session/cards`, `lib/missing` | `say.e2e`, `choices` (the missing word), `dev/session.check.mjs` | automated, seen in screenshots |
| Unlock rules, kanji and `active` | `lib/scheduler` | `scheduler` (unlocking), `store` | automated |
| `ts-fsrs` 5.4.2, 0.9, no short term, two grades | `package.json`, `lib/scheduler` | `scheduler` (1, 3, 8, 22 days) | automated |
| Study day from 4 a.m., dates only | `lib/days` | `days`, `store` (time) | automated |
| One card per word a day, lowest recall first | `lib/scheduler` | `scheduler` (siblings), `year` | automated |
| Leftovers wait | `lib/scheduler` | `session`, `year` | automated |
| Known = pass after 14 days, listening and reading apart | `lib/scheduler`, `lib/measures` | `scheduler`, `evidence`, `other/390/progress-final-full` | automated |
| Romaji to kana, any listed reading, katakana equal | `lib/kana`, `lib/answer` | `typed`, `course` | automated |
| The exact mora is marked | `lib/answer` | `typed`, `e2e/typed-corrected` | automated |
| Unlocked cards first, at least one new word, next dialogue first | `lib/scheduler` | `scheduler` (new prompts) | automated |
| 3 a day, +1 after 3 completed sessions | `lib/scheduler` | `scheduler` (workload), `year` | automated |
| Ceiling formula, last 100, over 60 s ignored, at most 7 | `lib/scheduler` | `scheduler` (workload) | automated |
| Over 9 minutes of due cards: 0 new | `lib/scheduler` | `scheduler`, `year` | automated |
| No reset after a missed week | `lib/scheduler` | `year` (two absences) | automated |
| Simulated figures: 36 words, absence cleared in 3 days | `tests/sim/simulate.ts` | `npm run test:sim`: 32 to 34 words, 11 to 21 days late in the year | not met as written, see DECISIONS |

## 4. Ear training

| Requirement | Where | Evidence | State |
|---|---|---|---|
| Two buttons, instant feedback, 40 trials, weakest first | `lib/pairs`, `screens/session/practice` | `evidence` (minimal pairs), `e2e/a-pairs-answer` | automated |
| Five contrasts, 8 pairs each, real words | `content/source/pairs` | `check` | automated |
| 4 training voices, a fifth only for the tests | `content/source/speech` | `check` (held-out voice fails), `evidence/audio/report.json` | automated |
| Five suitable voices confirmed | `evidence/audio/report.json` | Measured only. Nobody has listened | needs owner |
| Same pitch pattern where possible | `content/source/pairs` | `check`: 39 of 40 by their written accents. In the sound itself 11 of 195 differ, all in practice (`evidence/audio/report.json`) | partly |
| Dictation, mora by mora, standard spelling, spaces ignored | `lib/answer` | `typed`, `course`, `session-a.e2e` | automated |
| Shadowing: loop, slow, record, play beside the model | `screens/session/shadowing`, `platform/recorder` | `session-b.e2e`, `recorder`, `e2e/b-recorded`. No test for loop | seen in screenshots |
| No speech recognition, no pronunciation score | whole source | None found | seen by reading |

## 5. Pilot content

| Requirement | Where | Evidence | State |
|---|---|---|---|
| Day 0: paper test, 100 words, 160 trials, dialogue A | `screens/assessment`, `lib/today` | `baseline.e2e`, `evidence` (Today) | automated |
| The paper test itself | the owner, on paper | | needs owner |
| Word checks and unseen dialogues typed as heard, stored apart from the result (owner's change) | `screens/assessment`, `lib/measures` | `baseline.e2e`, `final.e2e`, `heard`, `upgrade-test` | automated |
| Words heard on day 0 left out | `lib/scheduler` | `scheduler` | automated |
| Day 15: same trials, dialogue B, words of sessions 1 to 7 | `lib/today`, `lib/measures`, `screens/assessment` | `evidence`, `store`, `other/390/today-final`, `final.e2e` | automated |
| 100 words from the N5 list, covering the dialogues | `content/source/words` | `check`. 4 words outside the list, see DECISIONS | automated |
| Polite and plain form of each verb | `tools/content/build.ts` | `check` (帰る) | automated |
| 7 dialogues of 6 to 8 lines, topics as in the table | `content/source/dialogues` | `check` | automated |
| A and B unseen and matched | `content/source/dialogues` | `check` (length, grammar, words) | automated |
| Outside words have a tap-to-see note | `tools/content/build.ts`, `screens/session/dialogue` | `check`, `session/dlg-a6-word` | automated |
| Reading, meaning, part of speech from JMdict | `tools/content/check.ts` | `check` | automated |
| Loan origin, on'yomi, all CC-CEDICT readings, Unihan | `tools/content/check.ts` | `check` | automated |
| Audio reading equals the stored one | `tools/voice/listen.py` and `evidence/audio/speech-heard.json` for every made sound | `check`, `reading`, `voice:verify` | automated, by speech recognition and not by a person |
| Grammar note names a published page | `content/source/dialogues` (Irodori) | `check` tests that a source is there, not that the page says so | automated |
| Taught grammar and listed words only | `tools/content/gate.ts` | `check` | automated |
| Reviewed by a second model | `content/reviews`, `tools/content/review.ts` | `tests/content/review.test.ts`. The check fails while a verdict is missing or old | automated |
| Mark "not checked by a native speaker" | `ui/ui.tsx` | `e2e/a-ear-good`, `e2e/a-dictation-wrong` | seen in screenshots on cards and dictation, gap 9 for the tests |
| "This looks wrong" suspends and logs, on every card | `screens/session/parts`, `app/store` | `store` (reports), `typed.e2e`, `e2e/typed-report` | automated, gap 10 |
| Corrections table | `content/source` | 易, 便宜, 心中, 書ぐ in `check`. The other examples are not in the course | automated |

## 6. Data model

| Requirement | Where | Evidence | State |
|---|---|---|---|
| Types as given, with additions | `src/types.ts` | `npm run typecheck` | automated |
| Reviews only added, never changed | `platform/db` | `db` (duplicate refused) | automated |
| Content and progress apart. Removed entry suspended | `platform/db`, `app/store` | `db` (reconcile), `store` (removed entries) | automated |

## 7. Platform, offline and recovery

| Requirement | Where | Evidence | State |
|---|---|---|---|
| Static app that also works in a sub-folder | `vite.config.ts` | `gate.e2e` | automated |
| Hosted | | GitHub Pages, `evidence/logs/live-site.log` | automated |
| Licence texts shipped and stored offline | `public/notices.txt`, Settings | `notices` compares them with the packages | automated |
| Audio made at build time and credited | `tools/voice`, Settings | `evidence/audio/report.json` | automated |
| Sound from the cached file, unlocked by the first tap (an audio element instead of Web Audio, see DECISIONS) | `platform/audio` | `audio` with a stand-in for the phone | needs iPhone |
| Update complete, checked, used on next launch | `src/sw`, `platform/offline` | `update.mjs` | automated |
| Schema change: snapshot, one transaction, restore | `platform/db`, `platform/migrations` | `db` (schema changes) | automated |
| One backup file by the share sheet | `platform/backup` | `backup`, `backup.e2e` | needs iPhone |
| Reminder every 7 days, and on day 0 after 20 answers of the word check | `screens/today/BackupNudge` | `backup-nudge`, `other/390/today-paused` | automated |
| Restore checks first, all or nothing | `platform/backup`, `platform/db` | `backup`, `db` (replaceAll), `backup.e2e` | automated |
| A tab shows install steps and blocks study | `main.tsx`, `screens/install` | `gate.e2e`, `e2e/gate-install` | automated |
| Persistent storage asked for, not promised | `platform/env`, `app/store` | `env`, `e2e/baseline-welcome-keep` | automated |

## 8. Acceptance tests

| Feature | Evidence | State |
|---|---|---|
| Scheduling, 365 days | `year`, with five time zones and travel. Accepts 10 and 4 minutes, gap 6 | automated |
| Due dates | `days` (9 p.m. then 7 a.m., change of time zone) | automated |
| Workload control | `year` (15 s with a full queue, 7 days away) | automated |
| Typed answers | `typed`, `typed.e2e` | automated |
| Kanji hidden | `session-a.e2e`, `session-b.e2e`, `baseline.e2e` search the screen and the accessible names. `e2e/a-ear-type`, `a-listen-first`, `a-dictation` | automated, seen in screenshots |
| Content checks | `check` (易, 便宜, たい, エエガ) | automated |
| Recovery | `backup`, `store`, `backup.e2e` | automated, and needs iPhone (rows 16, 17) |
| Interrupted update | `update.mjs`, on the sample site and on the final build | automated, and needs iPhone (row 18) |
| Offline full session | `session-b.e2e` ends with the server gone | needs iPhone (row 11) |
| Audio: first tap, lock, app switch | `audio` | needs iPhone (rows 4, 6, 7) |
| Recording | `recorder`, `session-b.e2e` with a fake microphone | needs iPhone (row 13) |
| Session length | `year`, by the app's clock | needs iPhone (row 12) |

Row numbers refer to [IPHONE-CHECKLIST.md](../IPHONE-CHECKLIST.md). "Works on iPhone" may only be written after the owner has run them.

## Master prompt: screens

| Screen | Evidence | State |
|---|---|---|
| Design: colours, type sizes, icon, play button | `src/styles/app.css`. Contrast recalculated in this audit: 4.8:1 for the lightest text on paper, 6.2:1 or more for the rest | seen in screenshots |
| Owner's wish: sound and animation for right and wrong, more pictures | `src/ui/feedback.ts`, `platform/audio`, `src/ui/Picture`, `Person`, `Scene`, `Journey`, `Party` | `audio`, `tests/ui/pictures`, `backup.e2e` (the switch), automated, seen in screenshots. How it sounds and feels needs iPhone (row 12a) |
| Owner's wish: own keyboard with suggestions | `src/lib/composer`, `screens/session/Keyboard`, `KanaField` | `composer`, `keyboard.e2e`, automated, seen in screenshots. The feel of the keys needs iPhone (rows 5 and 15) |
| Owner's wish: right or wrong in every test, meanings by choice, characters | `screens/assessment`, `lib/choices`, `ui/Buddy` | `choices`, `baseline.e2e`, `final.e2e`, `upgrade-test` (old answers stay), automated, seen in screenshots |
| 44 px targets, names, headings, focus order, no sideways scroll | `accessible` and `focusOrder` in the browser tests | automated |
| VoiceOver, large text, reduced motion | `session/*-t135`, `session/*-t200`, `other/390-text135`. Reduced motion is in the CSS, no test found | needs iPhone (rows 10, 20) |
| 1 Install and readiness | `gate.e2e`, `baseline.e2e`, `e2e/gate-*`, `e2e/baseline-*` | automated, seen in screenshots |
| 2 Today, all states | `evidence` (Today), `e2e/a-today`, `e2e/b-resume-dialogue`, `other/390/today-*` | automated, seen in screenshots |
| 3 Listening, retry without a grade, no media titles | `session-a.e2e`, `audio`, `other/390/sound-error` | automated, seen in screenshots |
| 4 Answer and meaning | `typed.e2e`, `session` (one grade), `e2e/typed-corrected`, `session/say-*` | automated, seen in screenshots |
| 5 Dialogue and practice, microphone denied | `session-a.e2e`, `session-b.e2e`, `recorder`, `session/dlg-b3-denied` | automated, seen in screenshots |
| 6 Finish and progress, no combined score | `evidence`, `other/390/progress-*`, `e2e/a-summary`. Speaking not shown | seen in screenshots, gap 15 |
| 7 Settings and recovery | `backup.e2e`, `other/390/settings-*`, `other/390/restore*` | automated, gap 12 |

## Master prompt: release gates

| Gate | Evidence | State |
|---|---|---|
| Traceability list | this file | seen by reading, with the gaps above |
| Voices, rights and access checked early | `content/source/voices`, `content/source/speech`, credits in Settings | automated |
| No secrets, full datasets, exports or recordings in the site | `.gitignore`, `content/reference` holds excerpts only | seen by reading |
| First flow with 予約, with real intervals | `store` (vertical slice), `scheduler` (worked example) | automated |
| Double taps, reload, background, 4 a.m. | `store`, `session` | automated |
| Defaults written down | [DECISIONS.md](DECISIONS.md) | seen by reading |
| Backup with tests, open session and reports, full round trip | `backup`, `store`, `backup.e2e` | automated |
| Test material kept out of practice | `check`, `evidence` | automated |
| Release stops without audio, reading or source | `check`, inside `npm run build` | automated |
| Release stops without the required review | `tests/content/review.test.ts`, `npm run check:content` | automated |
| Final build: offline and update checked | `evidence/logs/update-dist.log` | automated |
| Screens at 390 × 844, main flows at 375 × 667 and 430 × 932 | `e2e/`, `session/`, `other/`. The auditor looked at a selection, mostly at 390 | seen in screenshots |
| Live address checked | `evidence/logs/live-site.log` | automated |
| README, iPhone checklist | written | seen by reading |
| QA report | [QA-REPORT.md](QA-REPORT.md) | seen by reading |
