# Claude Code master prompt • Japanese listening pilot

Act as the product designer, senior TypeScript engineer and QA lead for this personal iPhone app. Build M1 in the current project. Read this entire file before coding. The original SPEC.md v2.1 is included below. Its sections 1–8 govern product behavior, section 9 illustrates a journey and section 10 governs delivery. Keep section 11 out of the build. If a local SPEC.md differs, identify meaningful changes and respect the owner's latest instructions. Preserve existing work.

## How to work

Inspect the repo, instructions, tooling, available datasets, audio engine and hosting first. Write a short plan in STATUS.md and immediately execute it. Work through one continuous milestone. Make small coherent local commits where available. Update STATUS.md after meaningful changes with tested behavior, evidence paths, open issues and the exact next action. Resume from there after context loss. Avoid routine approval stops. Do not spend money, upload private data, publish externally or change an existing deployment without authorization. If a dependency is unavailable, finish all independent work and report the smallest remaining action. A plan, a pretty prototype or a scaffold is insufficient.

## Design direction

Use the working name **Mimi**. Make the experience feel like a beautifully typeset pocket listening companion. The voice is the focus. The strongest visual moment is the transition from hearing a sound to understanding it. English navigation and concise instructions. Japanese takes visual priority when permitted. Chinese appears as a useful comparison after reveal.

- Start with warm paper #F8F7F3, charcoal #192521, deep pine #14594B and white on filled primary actions. Use restrained rust for corrections. Define semantic tokens and check actual contrast. Pair the iOS system UI stack with Hiragino Sans and local Japanese fallbacks. Mark language spans correctly. No remote fonts. Use tabular digits for time, 17px base copy, 22–26px headings and 36–48px target words that scale and wrap gracefully. Give kana and ruby ample vertical space.
- Use a 4px spacing unit, 20px side gutters, 24–32px between groups, subtle dividers and one consistent family of outline icons. Favor open space and clear alignment. Avoid a dashboard of floating tiles, decorative gradients, flags, mascots, stock art, fake waveforms and motivational clutter. Design a simple original Home Screen icon using two offset sound arcs. Echo that shape on the play control.
- One obvious next action per state. Put it in easy thumb reach, above the safe area or keyboard. Use at least 44 × 44 CSS px targets and approximately 54px primary button height. No action depends solely on a gesture, animation or color. Support VoiceOver, keyboard focus, enlarged text and reduced motion. Use short transitions that never delay playback. Keep controls stable during loading, replay and feedback.

## Screens to design and implement

1. **Install and readiness.** In a browser tab show concise illustrated Home Screen steps and no study entry. Standalone first launch explains the offline download, its real progress, retry and audio check. Keep mic permission contextual. Lead into the separate baseline, with the paper test clearly distinguished from in-app tasks. Support resuming interrupted assessments.
2. **Today.** Outside study use three labeled destinations, Today, Progress and Settings. Make session number, available time and a single Start or Resume button dominant. A quiet five-part timeline shows the order and minutes. Show actual pending reviews and new prompts in one line. Give a short reason when new prompts pause. Use neutral session labels before listening. Never preview the answers. Handle baseline, missed days, partial sessions, finished days and the final assessment explicitly.
3. **Listening.** Hide navigation during focused practice. A compact header contains exit with saved progress, block name and remaining time. Center a large circular Play or Replay button with a clear playing state. Below it use one short instruction such as “What did you hear?” Anchor “Reveal meaning” near the bottom after playback. Before reveal, expose no answer through text, images, accessibility names, captions, media titles or notifications. Give audio errors a retry path without grading the learner.
4. **Reveal and recall.** Keep playback within reach. Show the English meaning first, followed by the Japanese word, reading, playable example and any useful Chinese distinction. Put reporting and provenance within easy reach. Use equally accessible “Missed” and “Got it” buttons. On reading prompts isolate the target kanji and input. For よやっく versus よやく, identify the extra っ inline and in words. Let the learner retry without writing a second grade. On speaking prompts withhold the model until the learner has attempted the phrase.
5. **Dialogue and practice.** Give Day A a visible listen count. Respect the exact question, kana, replay and kanji sequence. Use a clean speaker-aligned transcript with line replay once permitted. Day B leads from gaps into line-by-line shadowing. Distinguish model and personal playback, show recording clearly and offer recovery after permission denial. Use wide paired choices for contrast trials. Dictation keeps input and submit visible with the keyboard open. Never expose held-out material in practice.
6. **Finish and progress.** Show tomorrow’s estimated workload, separate listening and reading evidence and one clear Done action. Keep optional roleplay outside the timer. Show honest empty states and denominators. Distinguish an initial correct response from the 14-day criterion. Surface the pilot measures from section 10 without a composite proficiency score. No fake sample statistics.
7. **Settings and recovery.** Show offline readiness, last successful backup, export, restore preview, destructive confirmation, credits, source licenses and content version. Explain failures in plain language. Keep recordings local and discard temporary recordings after use unless explicitly retained by the learner.

## Implementation order and release gates

- Establish a traceability checklist connecting each requirement to implementation and evidence. Confirm five distinct suitable voices before building the minimal-pair module. Reserve the fifth for tests. Check local VOICEVOX Nemo access, data rights and availability early. Keep secrets, source datasets with redistribution restrictions, personal exports and recordings out of the public bundle.
- Build a working vertical slice first. Go from Today through audio, reveal, grading, persistence and resume with 予約. Inspect the actual rendered screens and refine hierarchy before extending the visual system. Use the pinned scheduler for real intervals. Never hardcode the worked example’s dates.
- Implement the remaining session, assessment and content systems. Keep the clock, scheduler, scoring and content checks separately testable. Persist block position and grades atomically where appropriate. Test double taps, reload, backgrounding and the local 4 a.m. boundary. Preserve the ten-minute dialogue and 30-minute cap. Define interrupted-session handling explicitly. Do not silently count an incomplete dialogue as complete.
- Document reasonable defaults where the spec is silent. Start with an 8-second review estimate until valid timings exist. Test slow reviews with a due queue large enough to trigger the specified backlog rule. Slow speed alone does not force zero. When no eligible unseen word remains, record that fact instead of inventing one. Keep practice retries outside scheduling. Extend the versioned backup to preserve assessment results, active session state and reported issues. Prove a complete round trip.
- Build the complete validated course and all required audio. Audit coverage by count, source, voice and role. Keep fixtures isolated in development. Fail release on missing required evidence, audio, rights or validation. Never invent source references, independent model review, native review or test outcomes. Keep test answers and held-out voices out of training flows. Verify the production offline bundle and update rollback.
- Run every section 8 automated check plus type checks and a production build. Use browser automation where available. Capture and actually inspect screenshots of every screen and key state at 390 × 844. Stress-test the main flows at 375 × 667 and 430 × 932, including long Japanese text, larger text, keyboard, offline errors and an interrupted session. Use an isolated standalone test harness if needed. Never ship a bypass of the installation gate. Fix clipping, overlaps, hidden actions, answer leaks and inconsistent spacing, then recapture. Save evidence paths in STATUS.md. Browser emulation cannot certify physical iPhone behavior.
- Prepare deployment using the authorized static host and verify the live URL if authorized. Otherwise provide a deployable build when validation allows and record deployment as pending. Do not claim M1 complete with a missing release gate. Provide README setup, content regeneration, test and deployment commands, a one-page IPHONE-CHECKLIST.md covering every device row, and a concise QA report. Mark unrun checks explicitly.

End with a short owner handoff showing what works, how to open it, the strongest screenshot evidence, automated results, remaining blockers and the first iPhone check. Stop before running the learner's pilot. Begin now after reading the attached specification.

---

# Original specification • included in full

# Japanese app: build spec v2.1

A personal iPhone web app for one learner. Read this whole file before writing code. Build only sections 1–8. Section 11 is off limits until the pilot is done.

**Learner:** about 30% of N5, reads Chinese, speaks Cantonese and Mandarin, 30 minutes a day, iPhone. Goals: talking to people, anime and games, travel, JLPT and work.
**App language:** English, with Chinese notes only where the comparison helps.
**Core problem to solve:** Chinese literacy lets the learner read words they cannot hear or say. The app must never let kanji do the work.

## 1. What this is for

The pilot answers one question: does this daily session make the learner understand words and dialogues they could not understand before?

No level promises. The app never shows "N5 ready". N5 readiness is only claimed after a fresh, timed official sample test. The JLPT runs in the US only in December, so the earliest sitting is Sunday 5 December 2027. At 30 minutes a day that is about 171 hours from now, just under the low end of the 175–315 hours estimated to remain, so treat it as possible, not expected. Decide when registration opens in August 2027, using a sample test taken that month.

## 2. The daily session (30 minutes, hard stop)

| Minutes | Block | Rule |
|---|---|---|
| 0–9 | Reviews | Stops at 9 minutes even if cards remain. In the pilot this block takes only 1–2 minutes. Unused time goes to a second ear task, then to replaying an earlier dialogue. |
| 9–12 | New prompts | Stops at 3 minutes even if the daily number is not reached. Skipped when there is a backlog (section 3). |
| 12–22 | Connected dialogue | Protected. Never shortened, never less than 10 minutes. |
| 22–28 | One ear or speaking task | Rotates: minimal pairs, dictation, shadowing. |
| 28–30 | Finish | Re-ask today's misses once (no schedule change), save, show tomorrow's load. |

**Dialogue block.** Each dialogue is used in two sessions. Dialogues advance by completed session, not by date, so a missed day skips nothing.
- Day A: listen twice with no text, answer 3 questions, reveal kana, listen again, then reveal kanji and notes.
- Day B: listen once, 5 grammar gap-fills with audio, then shadow line by line.

A "Talk to Claude" button copies a roleplay prompt (level, today's grammar, polite or casual, short turns, let me retry first, at most two corrections at the end). It is optional, online only and outside the 30 minutes. No API key exists anywhere in the project.

## 3. Cards and scheduling

A **prompt** is one card with its own independent schedule. A word can have up to three.

| Card | Shows | Learner does | Marked by | Unlocks |
|---|---|---|---|---|
| `ear` | Audio only | Recalls the meaning, then reveals | Self: Got it / Missed | First |
| `eye` | The word in kanji | Types the reading | App, exact kana match | After `ear` passes on a later day. Only for words with kanji. |
| `say` | English meaning plus situation | Says it aloud, then hears it | Self: Got it / Missed | After `eye` (or `ear` if no kanji) passes on a later day. Only for words tagged `active`. |

- **Scheduler:** `ts-fsrs`, version pinned (5.4.2 tested), target retention 0.9, `enable_short_term: false`. Two grades only: Missed = Again, Got it = Good.
- **Study day:** starts at 4 a.m. local time. A card is due if its due *date* is today or earlier; never compare clock times. (Simulated: with study times varying by 2 hours, comparing clock times makes 59% of reviews late, against 3% by date.)
- **Siblings:** never show two cards of the same word on one day. The one with the lowest predicted recall goes first.
- **Order:** due cards run lowest predicted recall first. Leftovers wait for tomorrow.
- **Known** means `ear` has passed after a gap of 14 days or more, and so has `eye` if the word has kanji. Show the two separately. Never merge them into one score.

**Typed answers.** Convert romaji to kana inside the app, so the phone keyboard never suggests kanji. Accept any reading listed for that entry, and treat hiragana and katakana as equal. A missing long vowel, small っ or voicing mark is wrong; highlight the exact mora.

**Workload control.** New prompts count all card types together.
0. Each day, unlocked `eye` and `say` cards come first, but at least one prompt is a new word. New words come from the next dialogue before anything else.
1. Start at 3 a day.
2. Add 1 after every 3 completed sessions, up to the ceiling.
3. Ceiling = `floor(540 / (10 × median seconds per review))`, using the last 100 reviews, never above 7. Ignore any single review over 60 seconds. At 8 seconds that is 6; at 12 seconds it is 4.
4. If due cards × median seconds is over 9 minutes, new prompts are 0 that day.
5. After a missed week, do not reset anything. Rule 4 clears the backlog.

Simulated under these rules (without the 3-minute cap on new prompts, which may lower them a little): about 36 words met in the pilot, 575–940 in a year at 8–12 seconds per review, and a one-week absence cleared in 3 days.

*Why these numbers:* a simulation with `ts-fsrs` over one year gave these loads at 8 seconds per review. The low figure assumes 70% of first tries are right, the high one 40%.

| New prompts a day | Reviews a day after 2 weeks | After 1 year | Minutes a day after 1 year |
|---:|---:|---:|---:|
| 3 | 6–7 | 31–34 | 4–5 |
| 5 | 10–13 | 47–58 | 6–8 |
| 7 | 15–18 | 63–80 | 8–11 |
| 21 (7 words × 3 cards) | 41–47 | 201–235 | 27–31 |

## 4. Ear training

- Minimal pairs with a two-button answer and instant feedback, 40 trials a task, weakest contrast first.
- Contrasts: voicing (てんき / でんき), long vowels (おばさん / おばあさん), っ (きて / きって), ん, and ら / な.
- 8 pairs per contrast, 4 synthetic voices. Keep a fifth voice out of training and use it only for the day 0 and day 15 tests. Confirm five suitable voices exist before building this.
- Where possible, both words in a pair have the same pitch pattern, so the learner cannot answer from the melody.
- Synthetic voices are a compromise, because the research mostly used human speakers. If day 15 shows no gain, get human recordings before expanding this.
- Dictation: type a heard sentence in kana, compared mora by mora. Standard spelling counts (は, を, へ as particles); ignore spaces and punctuation.
- Shadowing: loop, 0.75× speed, record, play back beside the model. No speech recognition and no pronunciation score.

## 5. Pilot content

- **Day 0 (about an hour, separate from the 14 sessions):** the official N5 sample test on paper, an audio check of the 100 words, 160 minimal-pair trials in the held-out voice, and unseen dialogue A with 10 questions. Words already heard correctly are left out of new prompts.
- **Day 15 (about 30 minutes):** the same minimal-pair test, unseen dialogue B with 10 questions, and an audio check of every word met in the first 7 sessions.
- **100 words**, taken from the open N5 list and covering every key word in the 7 dialogues, weighted towards native Japanese words and katakana loanwords. Every verb stores its polite and plain forms.
- **7 dialogues** of 6–8 lines, plus **2 unseen dialogues** (A and B) matched for length, grammar and share of known words. Any dialogue word outside the 100 must be on the N5 list and gets a tap-to-see note.

| # | Grammar | Situation | Register | Chinese-speaker trap |
|---|---|---|---|---|
| 1 | に / で / へ | Weekend plans with a colleague | Polite | 在 covers both に and で |
| 2 | あります / います | Finding a cash machine | Polite | 有 and 在 do not split living and non-living |
| 3 | い / な adjectives | Shopping | Polite | Extra の: *大きいの家 |
| 4 | Verb groups, ます | First day at work | Polite | 帰る, 入る, 走る look like ru-verbs |
| 5 | て-form, てください | Asking hotel staff for help | Polite | Hearing っ and ん |
| 6 | Plain forms | Talking about an anime | Casual | Switching register mid-conversation |
| 7 | ている | Playing a game together | Casual | 結婚している = already married |

### Content checks (the build fails if any item lacks them)

| Field | Must match |
|---|---|
| Reading, meaning, part of speech | A named JMdict entry and sense |
| Loanword origin | The JMdict language tag |
| Kanji on'yomi | KANJIDIC2 |
| Chinese meaning | **All** CC-CEDICT readings of that word, not just the commonest |
| Cantonese reading | Unihan |
| Audio | The reading VOICEVOX reports equals the stored reading after normalising long vowels (えい/ええ, おう/おお), particles (は/わ, へ/え, を/お) and devoicing marks. Pitch is not checked. |
| Grammar note | A named page in the Irodori grammar notes or another published source |
| Dialogue and example sentences | Only taught grammar and listed words, checked by script, then reviewed by a second model |

Sentences written by AI are stored as `origin: "ai"`, and the app shows a small "not checked by a native speaker" mark until someone has checked them. Every card has a "this looks wrong" button that suspends it and logs a note.

### Corrections to the earlier research report

| Earlier claim | Correct version |
|---|---|
| から reverses 因为…所以 | Same order, reason first. から comes *after* the reason: 雨だから、行かない. |
| 心中 = double suicide | しんじゅう: joint suicide. しんちゅう: inner feelings, close to the Chinese meaning. |
| Chinese 便宜 = cheap | pián yi: cheap. biàn yí: convenient, close to Japanese べんぎ. |
| アルバイト is from English | From German *Arbeit*. |
| 我慢 is not a word in Chinese | It exists as a Buddhist term for pride. Not everyday Chinese. |
| 易 has the on'yomi やく | えき and い only. |
| 書く / 書ぐ as a listening pair | 書ぐ does not exist. Use real pairs only. |
| 放心 only means "dazed" | It has a second sense, "peace of mind". |
| Seven new words a day | See section 3. |
| 予約があります, 予約したいんですが (v2 of this spec) | Replaced in section 9. The first is stiff for a hotel desk; the second uses grammar the pilot never teaches. |
| N5-ready in 12 weeks | Removed. See section 1. |
| Licences do not matter for a personal app | A public website counts as sharing. Keep the credits page and keep derived dictionary data under CC BY-SA. |

## 6. Data model

```ts
type Entry = {
  id: string;                 // stable, never reused
  written: string; readings: string[]; pos: string;
  origin: "wago" | "kango" | "loan"; loanFrom?: string;
  meaning: string; context: string;
  forms?: { polite: string; plain: string };
  chinese?: { simp: string; trad: string; mandarin: string[]; cantonese: string[];
              relation: "same" | "partial" | "false-friend"; note: string };
  example: { ja: string; kana: string; en: string; origin: "tatoeba" | "ai" | "other"; sourceRef: string };
  audio: { word: string[]; example: string };   // file names
  active: boolean;
  checks: Record<string, { source: string; passed: boolean }>;
};
type Card    = { id: string; entryId: string; type: "ear" | "eye" | "say"; fsrs: object;
                 suspended: boolean; unlockedAt: string };
type Review  = { id: string; cardId: string; at: string; grade: "again" | "good";
                 ms: number; replays: number; typed?: string };           // append only
type Trial   = { at: string; contrast: string; voice: string; correct: boolean; heldOut: boolean };
type Session = { date: string; blocks: { name: string; seconds: number }[]; completed: boolean };
type Backup  = { app: "jp"; schemaVersion: number; contentVersion: string; exportedAt: string;
                 cards: Card[]; reviews: Review[]; trials: Trial[]; sessions: Session[];
                 settings: object; sha256: string };
```

Course content (read-only files) and progress (IndexedDB) are separate. Updating content never touches progress. A removed entry is suspended, not deleted.

## 7. Platform, offline and recovery

- Static web app: Vite and TypeScript, IndexedDB, service worker, hosted on GitHub Pages or Cloudflare Pages, opened from the Home Screen.
- Audio is generated at build time on the PC with VOICEVOX Nemo and credited in the app. Play it by decoding the cached file with Web Audio, unlocked by the first tap.
- **Updates:** download the new version completely, verify it, then switch on the next launch. If the download breaks, the old version keeps running.
- **Schema changes:** save an automatic snapshot first, migrate inside one transaction, and restore the snapshot on failure.
- **Backup:** one JSON file through the share sheet to Files or iCloud, with a reminder every 7 days. Restore checks the checksum first and replaces everything or nothing.
- **Home Screen only:** a Safari tab and the Home Screen app keep separate storage. In a tab, show install steps and block studying, so progress never splits in two.
- Ask for persistent storage at first launch. Treat it as a request, not a guarantee.

## 8. Acceptance tests

| Feature | Passes when | Where |
|---|---|---|
| Scheduling | 365 simulated days run with no sibling clash and no session over its limits | Automated |
| Due dates | Studying at 9 p.m. then 7 a.m. the next day still shows a card due that day; same after changing time zone | Automated |
| Workload control | Slow reviews (15 s) and a 7-day absence both bring new prompts to 0, then recover | Automated |
| Typed answers | おばさん for おばあさん fails with the right mora marked; romaji and katakana are accepted | Automated |
| Kanji hidden | No `ear` card, dictation or first listen has kanji on screen before the answer | Automated, screenshots |
| Content checks | Planting 易 = やく, 便宜 with one reading, or たい in a pilot dialogue breaks the build; えいが audio read as エエガ does not | Automated |
| Recovery | Export, wipe, restore: cards, reviews and next due dates are identical | Automated and iPhone |
| Interrupted update | Update cut off halfway: the old version opens with progress intact | Automated and iPhone |
| Offline | Force-close, airplane mode, reopen, finish a full session with audio | iPhone |
| Audio | Plays on first tap, after locking the phone, and after switching apps | iPhone |
| Recording | Record and play back inside the Home Screen app | iPhone |
| Session length | A real session ends within 30 minutes | iPhone |

"Works on iPhone" may only be written after the owner has run the iPhone rows.

## 9. Worked example: 予約 (よやく)

| Day | What happens |
|---|---|
| 1 | Hears よやく with a blank screen. Does not know it, reveals: "reservation, booking". Then sees 予約, the note 预约 / 預約 (same idea; Japanese also uses it for hotels and restaurants, where Chinese often says 预订), and the example ホテルを予約しました. Marked Missed. `ear` returns in 1 day. |
| 2 | Hears it again, gets it. `ear` returns in 3 days. `eye` unlocks for the next day. |
| 3 | Sees 予約, types よやっく. Wrong: the app marks the extra っ, plays the audio and asks for it again. `eye` returns in 1 day. |
| 4 | Types よやく. Right. `eye` returns in 3 days. `say` unlocks for the next day, because the word is tagged `active`. |
| 5 | `ear` is due, so `say` waits (one card per word per day). Correct, next `ear` in 8 days. |
| 6 | Prompt: "Tell the hotel you made a reservation." Says 予約しました, hears the model, marks it Got it. |
| 9–10 | Dialogue 5 (hotel staff) uses 予約 in a new sentence at normal speed. |
| 13 | `ear` passes after an 8-day gap. |
| 15 | Unseen dialogue B has a restaurant caller saying 予約をお願いします. A comprehension question depends on it. This is the real test. |

The word is not "known" yet. That needs a pass after a 14-day gap.

## 10. Roadmap: three milestones

**M1. Build the pilot app.** One milestone, not a chain of small handoffs. Claude Code plans its own steps, commits as it goes and keeps `STATUS.md` current so any new session can continue. Done when every automated test passes, screenshots of each screen have been looked at, the site is live and a one-page iPhone checklist is ready.

**M2. 14-day pilot.** The owner runs the iPhone checklist first. Only bug fixes during the pilot, no new features.

**M3. Decide from the results.**

| Measure | Target | If missed |
|---|---|---|
| Sessions completed | 10 of 14 | Shorten the session before adding anything |
| Median session length | 30 minutes or less | Cut the 22–28 block first |
| Words met in sessions 1–7, heard on day 15 | 80% | Lower new prompts, check audio quality |
| Unseen dialogue B | 7 of 10, and at least 2 more than dialogue A | More dialogue, fewer cards |
| Held-out voice, 160 trials | 10 points above day 0, or 85% | Get human recordings |
| Wrong content found | 2 items or fewer | Fix the checks before adding words |

These targets are design choices, not research findings. One learner over 14 days gives a rough signal: 160 trials still carry about ±10 points of chance, and 10 questions carry more. Use the results to choose the next step, not as proof.

## 11. Later, only if the pilot shows the need

More grammar and dialogues, graded reader, error log that makes cards, anime line import, pitch-accent display, handwriting for characters that differ from Chinese, reminders, cloud speech checking, native app.

Never: streaks, leaderboards, kanji-meaning lessons, an API key in the app.
