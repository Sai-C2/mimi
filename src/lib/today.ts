import type { TodayState } from "../app/contract.ts";
import type { AssessmentId, Course, Day, PracticeKind, Progress, Session } from "../types.ts";
import { addDays, diffDays } from "./days.ts";
import { nextDialogue, withClosed } from "./journey.ts";
import { PILOT_DAYS, pilotStart } from "./measures.ts";
import { dueList, planNew, workload } from "./scheduler.ts";
import { BUDGET_MS, practiceFor, totalRemaining } from "./session.ts";

const BASE_IN_APP: AssessmentId[] = ["base-audio", "base-pairs", "base-dialogue"];
const FINAL: AssessmentId[] = ["final-pairs", "final-dialogue", "final-audio"];
const PRACTICE: Record<PracticeKind, string> = { pairs: "Minimal pairs", dictation: "Dictation", shadowing: "Shadowing" };

/** What Today shows. The store closes a session from an earlier study day; until it has, this already treats it as closed. */
export function todayState(progress: Progress, course: Course, day: Day): TodayState {
  const p = withClosed(progress, day);
  if (p.active && !p.active.ended) return { k: "resume", active: p.active, minutesLeft: Math.ceil(totalRemaining(p.active) / 60_000) };

  const record = (id: AssessmentId) => p.assessments.find((a) => a.id === id);
  const finished = (id: AssessmentId) => !!record(id)?.finishedAt;
  const resuming = (id: AssessmentId) => !!record(id) && !finished(id);

  if (!BASE_IN_APP.every(finished)) {
    // The paper test comes first until it has been opened once or an in-app test has been started. It never blocks a session.
    const paperFirst = !record("base-paper") && !BASE_IN_APP.some(record);
    const next = paperFirst ? "base-paper" : BASE_IN_APP.find((id) => !finished(id))!;
    return { k: "baseline", next, done: (["base-paper", ...BASE_IN_APP] as AssessmentId[]).filter(finished), resume: resuming(next) };
  }

  const sessions = [...p.sessions].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const last: Session | undefined = sessions.at(-1);
  // One session per study day. Flying west can put the phone one day behind the last session, which is still that session's day.
  if (last && last.date >= day && diffDays(day, last.date) <= 1) return { k: "done", session: last, tomorrow: workload(p, course, addDays(last.date, 1)) };

  const start = pilotStart(p);
  const pilotDay = start === null ? 1 : Math.max(1, diffDays(start, day) + 1);
  if (pilotDay > PILOT_DAYS && !FINAL.every(finished)) {
    const next = FINAL.find((id) => !finished(id))!;
    return { k: "final", next, done: FINAL.filter(finished), resume: resuming(next) };
  }

  const dialogue = nextDialogue(p, course);
  const plan = planNew(p, course, day, dialogue.dialogueId);
  const { n, practice } = practiceFor(p);
  const minutes = (block: keyof typeof BUDGET_MS) => BUDGET_MS[block] / 60_000;
  return {
    k: "ready", n, dialogueDay: dialogue.day, dialogueNumber: dialogue.index + 1,
    dueCount: dueList(p.cards, p.reviews, day).length, newCount: plan.cards.length, ...(plan.reason ? { newPausedReason: plan.reason } : {}),
    missedDays: last ? Math.max(0, diffDays(last.date, day) - 1) : 0, lastWasPartial: !!last && !last.completed, pilotDay,
    minutes: [
      { block: "reviews", label: "Reviews and ear practice", minutes: minutes("reviews") },
      { block: "new", label: "New prompts", minutes: plan.cards.length ? minutes("new") : 0 },
      { block: "dialogue", label: "Dialogue", minutes: minutes("dialogue") },
      { block: "practice", label: PRACTICE[practice], minutes: minutes("practice") },
      { block: "finish", label: "Finish", minutes: minutes("finish") },
    ],
  };
}
