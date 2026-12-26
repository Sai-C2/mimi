# Working brief for everyone building Mimi in parallel

Read `docs/MASTER-PROMPT.md` in full first (the spec is embedded in it; its sections 1–8 are the law). Then `src/types.ts`, `src/app/contract.ts`, `src/platform/audio.contract.ts`, `src/ui/ui.tsx`, `src/ui/icons.tsx`, `src/styles/app.css`.
Stack: Vite 8, TypeScript 7 (strict), Preact 11, idb, wanakana, ts-fsrs 5.4.2 (pinned), vitest, playwright-core with `/usr/bin/google-chrome`, kuromoji (build tools only). Node 22 has `node:sqlite`. No other runtime dependency without a strong reason.

## Rules
- Only touch files you own. If a shared contract must change, make the smallest additive change and say so in your final report. Others are editing the same tree at the same time: never run `git add -A`, `git stash`, `git checkout`, `git reset` or a formatter over the tree. Commit only your own paths: `git add <paths> && git commit -m "…" -- <paths>` (retry on index.lock). End commit messages with these two lines:
  `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01DR6KHtXMNLcJqXXiRLViYG`
- Other people's modules may not exist yet. Code against the signatures here. While they are missing, type errors about them are expected; errors in your own files are not.
- Never invent evidence, sources, native review or test results. Report failures plainly. Don't weaken a check to make it pass.
- No secrets, no analytics, no remote fonts, no network calls except same-origin files. No streaks, scores merged across skills, mascots or motivational filler. Write UI copy as short plain English sentences without em dashes.
- 4 CPU cores are shared by all agents. Keep test runs targeted. Don't spawn further agents. Don't contact the user. Stop only processes you started.

## Audio ids (manifest keys, `public/audio-manifest.json`, type AudioManifest; files at `public/a/<hash>.mp3`)
`word/<entryId>/<voice>` two per word: entry number odd → f1 and m2, even → f2 and m1 · `example/<entryId>` (voice alternates like the first word voice) · `say/<entryId>` only when SAY_MODEL has it · `line/<dialogueId>/<i>` and `slow/<dialogueId>/<i>` (0.75× speed, d1–d7 only) · `gap/<dialogueId>/<i>` full sentence · `gram/<dialogueId>/<i>` grammar examples · `pair/<pairId>/<a|b>/<voice>` in f1,f2,m1,m2,held · `check/hello` (こんにちは, for the onboarding sound check)
Pair ids: `<contrast>-<1..8>`, in file order. Dialogue ids: d1…d7, ta, tb.
Course file: `public/course.json` (type Course).

## Module signatures (src/lib is pure, no DOM, no Date.now)
```ts
// lib/days.ts
studyDay(at: Date): Day              // local time, day starts 04:00
addDays(d: Day, n): Day; diffDays(a: Day, b: Day): number  // b - a
nextRollover(at: Date): Date
// lib/kana.ts
toHiragana(s): string                // katakana→hiragana, keeps ー
morae(kana): string[]                // small kana attach; っ ん ー are their own mora
liveKana(text): string               // romaji → kana as you type (trailing n, ny, k stay latin); leaves kana alone
finalKana(text): string              // on submit: trailing n → ん, width, trims
hasKanji(s): boolean
// lib/answer.ts
type Mark = { mora: string; kind: "ok"|"wrong"|"missing"|"extra"|"spelling"; expected?: string }
checkReading(typed, readings: string[]): { correct: boolean; typed: string; expected: string; marks: Mark[]; message: string }   // message names the exact error, e.g. "There is an extra small っ." "おばあさん has a long あ."
checkDictation(typed, expectedKana): { correct: boolean; right: number; total: number; marks: Mark[]; message: string }  // ignores spaces and punctuation; わ/え/お typed for particle は/へ/を is kind "spelling", not an error
// lib/scheduler.ts   (feeds ts-fsrs noon-UTC dates built from study days, so clock time and time zone never matter)
newCard(entry, type, unlockDay, nowIso): Card
applyGrade(card, grade, day): Card; recall(card, day): number; isDue(card, day): boolean
unlockAfter(card, entry, review, cards, nowIso): Card[]     // sibling cards newly created by this pass
dueList(cards, reviews, day): Card[]                         // siblings collapsed, lowest recall first, skips entries already shown today
medianSeconds(reviews): number                               // last 100, ignores >60 s, 8 until 10 valid timings exist
newLimit(progress, day): { limit: number; ceiling: number; reason?: string }
planNew(progress, course, day, dialogueId): { cards: Card[]; limit; reason? }   // creates ear cards for new words; words passed in base-audio are left out
isKnown(cardId, reviews): boolean                            // a pass after a gap ≥ 14 days
workload(progress, course, day): { due: number; fresh: number; minutes: number }
// lib/session.ts
startSession(progress, course, day, now: Date): { active: ActiveSession; newCards: Card[] }
currentStep(a: ActiveSession, course): Step
reduce(a: ActiveSession, e: SessionEvent, course): ActiveSession    // pure; "graded"/"next" semantics below
closeSession(a, now): Session; TOTAL_MS = 30 min; blockRemaining(a): number; totalRemaining(a): number
nextDialogue(progress, course): { dialogueId, day: "A"|"B", index }
// lib/pairs.ts
trialPlan(trials, course, seed): {pairId, contrast, side, voice}[]   // 40, weakest contrast first, training voices only
testPlan(course, seed): string[]                             // 160 "pairId/side/n", held-out voice, 32 per contrast
// lib/measures.ts   evidence(progress, course, day): Evidence   // section 10 measures plus separate listening/reading counts, each with numerator and denominator, null when there is no data
// lib/today.ts      todayState(progress, course, day): TodayState
// lib/roleplay.ts   roleplayPrompt(dialogue): string
// platform/db.ts    openStore(name?): Promise<Store>; Store = { load(): Promise<Progress>; commit(change: { put?: Partial<Record<StoreName, unknown[]>>; active?: ActiveSession|null; settings?: Settings }): Promise<void> (one transaction; reviews use add(), so a duplicate id aborts everything); replaceAll(p: Progress): Promise<void> (all or nothing); snapshots… }
// platform/backup.ts makeBackup(progress, contentVersion, nowIso): Promise<Backup>; readBackup(text): Promise<{ok:true,backup}|{ok:false,message}>; shareBackup(b): Promise<{ok,message}>
// platform/env.ts   isStandalone(): boolean; isIOS(): boolean; requestPersist(): Promise<boolean|null>
// platform/offline.ts startOffline(cb: (s: OfflineState)=>void): { retry(): void }
// platform/audio.ts `audio`; platform/recorder.ts `recorder`
```

## Session behaviour (decisions already made)
- Clock counts foreground active time only. One session per study day. Block budgets: reviews 0–9 min, new 3, dialogue at least 10, practice 6, finish 2, whole session never over 30.
- Reviews block: due cards; when they run out the rest of the nine minutes goes to a second ear task (pairs or dictation, never the same kind as today's practice), then to replaying an earlier dialogue if there is one, else move on. At 9:00 the block ends; an open card gets up to 60 s of grace, then closes ungraded.
- New prompts: stop at 3:00 (same grace). Unlocked eye/say first, at least one new word.
- Dialogue: steps in the exact spec order. If steps finish before 10:00 → `stay` (free replay) until 10:00. If steps are not finished at 10:00 they may continue, taking time from practice, until total 28:00. Then the dialogue is recorded as not completed and the same day A/B comes back next session. Practice gets whatever is left up to 6 min and is skipped at zero.
- Finish: re-ask today's misses once with no schedule change, then summary. At 30:00 the session closes whatever is showing.
- `completed` = the dialogue sequence was completed and the learner reached the finish block. Leaving early keeps everything and shows Resume; if the study day rolls over, the active session is closed as partial and its grades stay.
- Practice rotates by session number: pairs, dictation, shadowing. ear2 is pairs or dictation.
- Baseline order: base-paper (can be deferred), base-audio, base-pairs, base-dialogue. Sessions start after the three in-app parts. Final assessment opens on study day 15 counted from the first session: final-pairs, final-dialogue, final-audio.
- Audio check items: hear the word, then “I don't know it” (counts as missed, answer NOT shown) or “Reveal”, then Got it / Missed.
- Ear cards, dictation, first listens, pair trials and tests: nothing on screen, in accessible names, titles, alt text or the DOM may give away the answer before the reveal.
