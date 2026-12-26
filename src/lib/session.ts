import type { ActiveSession, BlockName, Card, Course, Day, Dialogue, DialogueStep, DialogueStepA, DialogueStepB, PracticeKind, Progress, Sentence, Session, SessionEvent, Step } from "../types.ts";
import { heardOnDayZero, dueList, planNew } from "./scheduler.ts";
import { rng, shuffle } from "./rng.ts";

const MIN = 60_000;
export const TOTAL_MS = 30 * MIN;
/** A card that is open when its block ends gets this much longer, then closes ungraded. */
export const GRACE_MS = MIN;
/** Block budgets from spec section 2. The dialogue figure is a minimum, the others are maximums. */
export const BUDGET_MS: Record<BlockName, number> = { reviews: 9 * MIN, new: 3 * MIN, dialogue: 10 * MIN, practice: 6 * MIN, finish: 2 * MIN };
/** Dialogue and practice must both be over by here, which leaves two minutes to finish. */
export const FINISH_AT_MS = TOTAL_MS - BUDGET_MS.finish;
export const STEPS_A: DialogueStepA[] = ["listen1", "listen2", "questions", "kana", "listen3", "kanji"];
export const STEPS_B: DialogueStepB[] = ["listen1", "gaps", "shadow"];
export const dialogueSteps = (day: "A" | "B"): DialogueStep[] => (day === "A" ? STEPS_A : STEPS_B);
const ROTATION: PracticeKind[] = ["pairs", "dictation", "shadowing"];

const dialogueOf = (course: Course, id: string): Dialogue | undefined => course.dialogues.find((d) => d.id === id);
const completedCount = (p: Progress): number => p.sessions.filter((s) => s.completed).length;

/**
 * Dialogues advance by completed session, never by date. Each is used on day A and day B.
 * After the last dialogue the course starts again from the first as review. Tests A and B are never returned.
 * `index` counts from 0 inside the course.
 */
export function nextDialogue(progress: Progress, course: Course): { dialogueId: string; day: "A" | "B"; index: number; review: boolean } {
  const done = completedCount(progress);
  const slot = done % (course.dialogues.length * 2);
  const index = slot >> 1;
  return { dialogueId: course.dialogues[index]!.id, day: slot % 2 === 0 ? "A" : "B", index, review: done >= course.dialogues.length * 2 };
}
/** Dialogues whose day B was completed, other than today's. Safe to replay with nothing spoiled. */
function earlierDialogues(progress: Progress, course: Course, today: string): Dialogue[] {
  const done = new Set(progress.sessions.filter((s) => s.completed && s.dialogueDay === "B").map((s) => s.dialogueId));
  return course.dialogues.filter((d) => d.id !== today && done.has(d.id));
}

export const sessionId = (day: Day): string => `s-${day}`;

export function startSession(progress: Progress, course: Course, day: Day, now: Date): { active: ActiveSession; newCards: Card[] } {
  const id = sessionId(day);
  if (progress.sessions.some((s) => s.id === id || s.date === day)) throw new Error(`There is already a session on ${day}.`);
  const n = completedCount(progress) + 1;
  const next = nextDialogue(progress, course);
  const entries = new Set(course.entries.map((e) => e.id));
  const reviews = dueList(progress.cards, progress.reviews, day).filter((c) => entries.has(c.entryId));
  const plan = planNew(progress, course, day, next.dialogueId);
  const known = new Set(progress.cards.map((c) => c.id));
  const newCards = plan.cards.filter((c) => !known.has(c.id)).map((c) => ({ ...c, unlockedAt: now.toISOString() }));
  const practice = ROTATION[(n - 1) % 3]!;
  // The second ear task is never today's practice. On shadowing days pairs and dictation take turns.
  const ear2: PracticeKind = practice === "pairs" ? "dictation" : practice === "dictation" ? "pairs" : (n / 3) % 2 === 1 ? "pairs" : "dictation";
  const earlier = earlierDialogues(progress, course, next.dialogueId);
  const dialogue = dialogueOf(course, next.dialogueId)!;
  const active: ActiveSession = {
    id, day, n, startedAt: now.toISOString(), dialogueId: next.dialogueId, dialogueDay: next.day,
    block: "reviews", ms: { reviews: 0, new: 0, dialogue: 0, practice: 0, finish: 0 },
    reviews: reviews.map((c) => c.id), reviewPos: 0, fill: "none", ear2, replayId: earlier.length > 0 ? earlier[n % earlier.length]!.id : null,
    fresh: plan.cards.map((c) => c.id), freshPos: 0, newLimit: plan.limit, ...(plan.reason ? { newPausedReason: plan.reason } : {}),
    dialogueStep: 0, dialogueDone: false, answers: dialogue.questions.map(() => null), gapAnswers: dialogue.gaps.map(() => null), shadowLine: 0,
    practice, practiceDone: false, practicePos: 0, misses: [], reaskPos: 0, pending: null, ended: null,
  };
  return { active: settle(active), newCards };
}

/* ───────── Clock ───────── */

const total = (a: ActiveSession): number => a.ms.reviews + a.ms.new + a.ms.dialogue + a.ms.practice + a.ms.finish;
export function totalRemaining(a: ActiveSession): number { return Math.max(0, TOTAL_MS - total(a)); }
/** Time left in the current block, for the header. 0 during a card's grace minute and once a dialogue runs past ten minutes. */
export function blockRemaining(a: ActiveSession): number {
  const left = BUDGET_MS[a.block] - a.ms[a.block];
  return Math.max(0, Math.min(left, a.block === "finish" ? TOTAL_MS - total(a) : FINISH_AT_MS - total(a)));
}
/** Milliseconds until the next moment at which a time rule can fire, so one long tick still respects every limit. */
function untilRule(a: ActiveSession): number {
  const t = a.ms[a.block];
  const marks = [TOTAL_MS - total(a)];
  if (a.block === "reviews" || a.block === "new") marks.push(BUDGET_MS[a.block] - t, BUDGET_MS[a.block] + GRACE_MS - t);
  if (a.block === "dialogue") marks.push(BUDGET_MS.dialogue + GRACE_MS - t, FINISH_AT_MS - total(a));
  if (a.block === "practice") marks.push(BUDGET_MS.practice - t, FINISH_AT_MS - total(a));
  return Math.min(...marks.filter((x) => x > 0));
}

/* ───────── Transitions. These work on a private copy. ───────── */

const cardOpen = (a: ActiveSession): boolean => (a.block === "reviews" ? a.fill === "none" && a.reviewPos < a.reviews.length : a.block === "new" && a.freshPos < a.fresh.length);
function leaveCards(a: ActiveSession): void {
  // A card that was graded but still on screen counts as done.
  if (a.pending) { if (a.block === "reviews") a.reviewPos += 1; else a.freshPos += 1; a.pending = null; }
  if (a.block === "reviews") { a.fill = "done"; a.block = "new"; } else a.block = "dialogue";
}
/** Applies every rule that can fire without another tap, until nothing changes. */
function settle(a: ActiveSession): ActiveSession {
  for (;;) {
    if (a.ended) return a;
    if (total(a) >= TOTAL_MS) { a.ended = a.block === "finish" && a.dialogueDone ? "complete" : "incomplete"; return a; }
    if (a.block === "reviews") {
      if (cardOpen(a)) { if (a.ms.reviews < BUDGET_MS.reviews + GRACE_MS) return a; leaveCards(a); }
      else if (a.ms.reviews >= BUDGET_MS.reviews || a.fill === "done") leaveCards(a);
      else if (a.fill === "none") { a.fill = "ear2"; a.practicePos = 0; }
      else if (a.fill === "replay" && !a.replayId) a.fill = "done";
      else return a;
    } else if (a.block === "new") {
      if (cardOpen(a) && a.ms.new < BUDGET_MS.new + GRACE_MS) return a;
      leaveCards(a);
    } else if (a.block === "dialogue") {
      if (total(a) >= FINISH_AT_MS) a.block = "finish";
      // The learner leaves the stay screen with a tap. After a minute without one, practice starts by itself.
      else if (a.dialogueDone && a.ms.dialogue >= BUDGET_MS.dialogue + GRACE_MS) toPractice(a);
      else return a;
    } else if (a.block === "practice") {
      if (a.practiceDone || a.ms.practice >= BUDGET_MS.practice || total(a) >= FINISH_AT_MS) a.block = "finish"; else return a;
    } else return a;
  }
}
function toPractice(a: ActiveSession): void { a.block = "practice"; a.practicePos = 0; a.shadowLine = 0; }
/** Past the block's time no further card opens. */
function advanceCard(a: ActiveSession): void {
  a.pending = null;
  if (a.block === "reviews") { a.reviewPos += 1; if (a.ms.reviews >= BUDGET_MS.reviews) leaveCards(a); }
  else { a.freshPos += 1; if (a.ms.new >= BUDGET_MS.new) leaveCards(a); }
}
const stepNow = (a: ActiveSession): DialogueStep | undefined => (a.block === "dialogue" ? dialogueSteps(a.dialogueDay)[a.dialogueStep] : undefined);
const currentCard = (a: ActiveSession): string | null => {
  if (a.block === "finish") return a.misses[a.reaskPos] ?? null;
  return cardOpen(a) ? (a.block === "reviews" ? a.reviews[a.reviewPos]! : a.fresh[a.freshPos]!) : null;
};
const doing = (a: ActiveSession): PracticeKind | null => (a.block === "practice" ? a.practice : a.block === "reviews" && a.fill === "ear2" ? a.ear2 : null);

/**
 * The whole session as a pure function. An event that does not belong to what is on screen (a double tap, a late
 * callback) returns the same object, so callers can skip the write.
 */
export function reduce(a: ActiveSession, e: SessionEvent, course: Course): ActiveSession {
  if (a.ended) return a;
  const s: ActiveSession = {
    ...a, ms: { ...a.ms }, reviews: [...a.reviews], fresh: [...a.fresh], misses: [...a.misses], answers: [...a.answers], gapAnswers: [...a.gapAnswers], pending: a.pending ?? null,
  };
  switch (e.e) {
    case "tick": {
      if (!(e.ms > 0) || !Number.isFinite(e.ms)) return a;
      let left = e.ms;
      while (left > 0 && !s.ended) {
        const slice = Math.min(left, untilRule(s));
        s.ms[s.block] += slice;
        left -= slice;
        settle(s);
      }
      return s;
    }
    case "graded": {
      if (s.block === "finish" || currentCard(s) !== e.cardId || s.pending === e.cardId) return a;
      if (e.grade === "again" && !s.misses.includes(e.cardId)) s.misses.push(e.cardId);
      if (e.advance === false) s.pending = e.cardId; else advanceCard(s);
      return settle(s);
    }
    case "next":
      if (s.pending !== e.cardId) return a;
      advanceCard(s);
      return settle(s);
    case "reasked":
      if (s.block !== "finish" || currentCard(s) !== e.cardId) return a;
      s.reaskPos += 1;
      return s;
    case "cardGone": {
      const wasCurrent = s.block !== "finish" && currentCard(s) === e.cardId;
      const drop = (list: string[], pos: number): number => {
        const i = list.indexOf(e.cardId);
        if (i < 0) return pos;
        list.splice(i, 1);
        return i < pos ? pos - 1 : pos;
      };
      const before = s.reviews.length + s.fresh.length + s.misses.length;
      s.reviewPos = drop(s.reviews, s.reviewPos); s.freshPos = drop(s.fresh, s.freshPos); s.reaskPos = drop(s.misses, s.reaskPos);
      if (s.reviews.length + s.fresh.length + s.misses.length === before) return a;
      if (s.pending === e.cardId) s.pending = null;
      if (wasCurrent && (s.block === "reviews" || s.block === "new") && s.ms[s.block] >= BUDGET_MS[s.block]) leaveCards(s);
      return settle(s);
    }
    case "fillDone":
      if (s.block !== "reviews" || (s.fill !== "ear2" && s.fill !== "replay")) return a;
      s.fill = s.fill === "ear2" ? "replay" : "done";
      return settle(s);
    case "answer": {
      // The first answer is the one that counts.
      const question = dialogueOf(course, s.dialogueId)?.questions[e.index];
      if (stepNow(s) !== "questions" || !question || (s.answers[e.index] ?? null) !== null) return a;
      s.answers[e.index] = e.choice;
      s.score = { correct: (s.score?.correct ?? 0) + (e.choice === question.answer ? 1 : 0), total: (s.score?.total ?? 0) + 1 };
      return s;
    }
    case "gap":
      if (stepNow(s) !== "gaps" || e.index < 0 || e.index >= s.gapAnswers.length || s.gapAnswers[e.index] !== null) return a;
      s.gapAnswers[e.index] = e.choice;
      return s;
    case "shadowLine":
      if ((stepNow(s) !== "shadow" && doing(s) !== "shadowing") || e.index < 0 || e.index === s.shadowLine) return a;
      s.shadowLine = e.index;
      return s;
    case "dialogueStep": {
      const now = stepNow(s);
      if (!now || (e.from !== undefined && e.from !== now)) return a;
      if (now === "questions" && s.answers.includes(null)) return a;
      if (now === "gaps" && s.gapAnswers.includes(null)) return a;
      s.dialogueStep += 1;
      if (s.dialogueStep >= dialogueSteps(s.dialogueDay).length) {
        s.dialogueDone = true;
        if (s.ms.dialogue >= BUDGET_MS.dialogue) toPractice(s);
      }
      return settle(s);
    }
    case "leaveDialogue":
      // The ten minutes are protected.
      if (s.block !== "dialogue" || !s.dialogueDone || s.ms.dialogue < BUDGET_MS.dialogue) return a;
      toPractice(s);
      return settle(s);
    case "practicePos":
      if (!doing(s) || e.pos < 0 || e.pos === s.practicePos) return a;
      s.practicePos = e.pos;
      return s;
    case "practiceDone":
      if (s.block !== "practice") return a;
      s.practiceDone = true;
      return settle(s);
    case "finish":
      if (s.block !== "finish") return a;
      s.ended = s.dialogueDone ? "complete" : "incomplete";
      return s;
  }
}

/** What the screen shows now. Never stored. */
export function currentStep(a: ActiveSession, _course: Course): Step {
  const id = a.dialogueId;
  if (a.block === "reviews" || a.block === "new") {
    const card = currentCard(a);
    if (card) {
      const review = a.block === "reviews";
      return { k: "card", phase: review ? "review" : "new", cardId: card, index: review ? a.reviewPos : a.freshPos, total: review ? a.reviews.length : a.fresh.length, ...(a.pending === card ? { graded: true } : {}) };
    }
    if (a.fill === "replay" && a.replayId) return { k: "replay", dialogueId: a.replayId };
    // Never today's dialogue when an earlier one exists: it has not been heard yet. See dictationPool for the first sessions.
    return { k: "practice", phase: "ear2", kind: a.ear2, dialogueId: a.replayId ?? id };
  }
  if (a.block === "dialogue") {
    const step = stepNow(a);
    if (!step || a.dialogueDone) return { k: "stay", dialogueId: id, day: a.dialogueDay, remainingMs: Math.max(0, BUDGET_MS.dialogue - a.ms.dialogue) };
    return { k: "dialogue", dialogueId: id, day: a.dialogueDay, step };
  }
  if (a.block === "practice") return { k: "practice", phase: "practice", kind: a.practice, dialogueId: id };
  const miss = currentCard(a);
  return miss ? { k: "card", phase: "reask", cardId: miss, index: a.reaskPos, total: a.misses.length } : { k: "summary" };
}

/**
 * Sentences for the dictation task. After the dialogue block it uses today's dialogue. Before it, today's dialogue
 * must stay unheard, so it uses an earlier dialogue, or in the first sessions the example sentences of words the
 * learner already heard correctly or has met, then of words that are not coming up today.
 */
export function dictationPool(a: ActiveSession, progress: Progress, course: Course, phase: "ear2" | "practice"): Sentence[] {
  const id = phase === "practice" ? a.dialogueId : a.replayId;
  const dialogue = id ? dialogueOf(course, id) : undefined;
  if (dialogue) return dialogue.lines;
  const fresh = new Set(a.fresh.map((c) => c.slice(0, c.lastIndexOf(":"))));
  const heard = heardOnDayZero(progress);
  for (const c of progress.cards) if (c.introducedDay !== null) heard.add(c.entryId);
  const lines = new Set(dialogueOf(course, a.dialogueId)?.lines.map((l) => l.kana));
  const usable = course.entries.filter((e) => !fresh.has(e.id) && !lines.has(e.example.kana));
  const random = rng(a.id);
  return [...shuffle(usable.filter((e) => heard.has(e.id)), random), ...shuffle(usable.filter((e) => !heard.has(e.id)), random)].slice(0, 8).map((e) => e.example);
}

/**
 * The stored record. `completed` needs the whole dialogue sequence and the finish block.
 * Used for a normal end, the 30 minute stop, and an unfinished session left over from an earlier study day.
 */
export function closeSession(a: ActiveSession, now: Date): Session {
  const names: BlockName[] = ["reviews", "new", "dialogue", "practice", "finish"];
  return {
    id: a.id, date: a.day, startedAt: a.startedAt, endedAt: now.toISOString(), n: a.n, dialogueId: a.dialogueId, dialogueDay: a.dialogueDay,
    blocks: names.map((name) => ({ name, seconds: Math.floor(a.ms[name] / 1000) })),
    completed: a.dialogueDone && a.block === "finish" && a.ended !== "incomplete", dialogueCompleted: a.dialogueDone,
    ...(a.score ? { questions: a.score } : {}),
    newIntroduced: a.freshPos + (a.block === "new" && a.pending ? 1 : 0), newLimit: a.newLimit, ...(a.newPausedReason ? { newPausedReason: a.newPausedReason } : {}),
  };
}
