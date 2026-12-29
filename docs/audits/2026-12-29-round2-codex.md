# Critic round 2 (Codex), build 23972431034b, commit cd7af12

Codex CLI, model gpt-6.3-astra, effort high, 2026-12-29, 12 minutes, exit code 0. **Verdict: do not ship.** 18 of its 32 findings of round 1 are fixed, 14 partly. An ordinary update kept a half-done word check. 21 new or remaining findings: 15 blockers, 5 major, 1 minor.

This is a shortened list in our words, grouped as we worked on them, so there are fewer rows than findings. The full answer is on the owner's computer. **The fixes below came after this audit. Codex has not looked at them again.** Codex could not listen and had no iPhone.

| Finding | What was done |
|---|---|
| A window with an old view can still start a second word check over the stored one, or replace a finished answer | Stored answers always win. Starting a test first reads the disk. Tests in `db.test.ts` |
| Restore counts a typed word and its meaning as one, and compares only totals, so losses can stay hidden | Compares step by step what the file does not have, and says how many test steps would be lost |
| "Everything you answered is saved" is not true for a card left in the middle | New text: a card left in the middle starts again |
| When the end of pair practice cannot be stored, the screen stays empty | It says so and offers "Try again". Same for dictation |
| ち is accepted for ティ | Kept, because the owner cannot tell from the letters alone. The message now says that the sound is ティ |
| Words marked under older rules are not marked again | Kept. Stored answers are not rewritten |
| A damaged sound leaves "Ready offline" on screen, and the pair test and the unseen dialogue cannot go on without it | Readiness is checked again. Both tests can go on after a failed sound. In the pair test it counts as a miss and says so |
| A new sentence is trusted without proof that anyone heard it | `voice:verify` refuses every new file without a speech recognition result for exactly this file and text |
| The unseen dialogues have other women's voices than practice | On purpose: the test uses voices never heard in practice. The brief said it wrongly |
| 静か was spoken as a question | Made again. Only polite endings with か rise now |
| "I can't tell" on listening cards has no sign or sound. A quick Next cuts the effect | Sign and sound added. The cut stays, so that Next is never slowed down |
| In the gap exercise the face does not belong to the voice | It does now |
| Settings can show "downloading" and a failure together | Only the failure |
| "0.75×" is not the speed of the new slow sentences. Some documents still describe the old voices | The button says "Slow". SPEC and TRACEABILITY corrected |
| Balance of the right answers was checked in the stored order, not the shown one | Checked as shown |
| The welcome screen says all audio is stored before it is | It says so only when it is |
| The reminder treats a started download as a finished backup for 7 days | Open. It only concerns browsers without the share sheet. The message asks to check the file |
| Some meaning choices still give the answer away: 一緒, 大丈夫, 海 | New alternatives |
| In the pair test each word keeps its side on day 15 | Kept, so that both days compare the same task |
| Single recordings are not named in the app | All 114 are listed in the notices |
| The checklist names a sound that does not exist and an old message. A test depends on line endings | Corrected |
