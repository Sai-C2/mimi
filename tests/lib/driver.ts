import type { Card, Course, Grade, Progress, Review, Session, SessionEvent, Step } from "../../src/types.ts";
import { applyGrade, makeReview, recall, unlockAfter } from "../../src/lib/scheduler.ts";
import { closeSession, currentStep, reduce, startSession } from "../../src/lib/session.ts";

/** Plays whole sessions through the real reducer and scheduler, the way the store does, without a database. */
export type Learner = {
  /** Seconds on a card. */ seconds(card: Card, phase: "review" | "new"): number;
  grade(card: Card, predicted: number): Grade;
  /** Seconds per dialogue step. */ dialogueStep?: number; /** Seconds per practice item. */ practiceItem?: number; practiceItems?: number;
  /** Stop here, as if the learner closed the app for good that day. */ quitAt?(step: Step): boolean;
};
/** Length of one clock event. The app sends shorter ones; the reducer splits any length at the exact limits. */
const TICK = 4000;
export type Shown = { card: Card; phase: "review" | "new"; review: Review };
export type Played = { progress: Progress; session: Session; shown: Shown[]; steps: Step[] };

export function playSession(start: Progress, course: Course, day: string, now: Date, learner: Learner): Played {
  const entries = new Map(course.entries.map((e) => [e.id, e]));
  const begun = startSession(start, course, day, now);
  let a = begun.active;
  const cards = new Map([...start.cards, ...begun.newCards].map((c) => [c.id, c]));
  const reviews: Review[] = [], shown: Shown[] = [], steps: Step[] = [];
  let clock = now.getTime();
  const send = (e: SessionEvent) => { a = reduce(a, e, course); if (e.e === "tick") clock += e.ms; };
  const wait = (seconds: number) => { for (let left = seconds * 1000; left > 0 && !a.ended; left -= TICK) send({ e: "tick", ms: Math.min(TICK, left) }); };
  const same = (s: Step) => JSON.stringify(currentStep(a, course)) === JSON.stringify(s);
  for (let guard = 0; !a.ended; guard += 1) {
    if (guard > 5000) throw new Error("The session does not end.");
    const step = currentStep(a, course);
    if (steps.at(-1)?.k !== step.k || JSON.stringify(steps.at(-1)) !== JSON.stringify(step)) steps.push(step);
    if (learner.quitAt?.(step)) break;
    if (step.k === "card" && step.phase === "reask") { wait(5); send({ e: "reasked", cardId: step.cardId }); }
    else if (step.k === "card") {
      const card = cards.get(step.cardId)!;
      const phase = step.phase === "review" ? "review" as const : "new" as const;
      const seconds = learner.seconds(card, phase);
      wait(seconds);
      if (a.ended || !same(step)) continue; // The block closed the card ungraded.
      const grade = learner.grade(card, recall(card, day));
      const at = new Date(clock).toISOString();
      const review = makeReview(card, { sessionId: a.id, day, at, grade, ms: seconds * 1000, replays: 0 });
      const next = applyGrade(card, grade, day);
      cards.set(card.id, next);
      for (const c of unlockAfter(next, entries.get(card.entryId)!, review, [...cards.values()], at)) cards.set(c.id, c);
      reviews.push(review); shown.push({ card, phase, review });
      send({ e: "graded", cardId: card.id, grade });
    } else if (step.k === "practice") {
      const item = learner.practiceItem ?? 8;
      for (let i = 0; i < (learner.practiceItems ?? 40) && same(step); i += 1) { wait(item); if (same(step)) send({ e: "practicePos", pos: i + 1 }); }
      if (same(step)) send(step.phase === "ear2" ? { e: "fillDone" } : { e: "practiceDone" });
    } else if (step.k === "replay") { wait(60); if (same(step)) send({ e: "fillDone" }); }
    else if (step.k === "dialogue") {
      wait(learner.dialogueStep ?? 70);
      const d = course.dialogues.find((x) => x.id === step.dialogueId)!;
      if (step.step === "questions") d.questions.forEach((q, index) => send({ e: "answer", index, choice: q.answer }));
      if (step.step === "gaps") d.gaps.forEach((g, index) => send({ e: "gap", index, choice: g.answer }));
      send({ e: "dialogueStep", from: step.step });
    } else if (step.k === "stay") { if (step.remainingMs > 0) wait(step.remainingMs / 1000); else send({ e: "leaveDialogue" }); }
    else { wait(5); send({ e: "finish" }); }
  }
  const session = closeSession(a, new Date(clock));
  return { progress: { ...start, cards: [...cards.values()], reviews: [...start.reviews, ...reviews], sessions: [...start.sessions, session], active: null }, session, shown, steps };
}
