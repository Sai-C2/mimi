import type { ActiveSession, BlockName, Course, Day, Progress, Session } from "../types.ts";

/** Where the learner is in the course. Shared by the scheduler, the session and Today. */

export const completedCount = (p: Progress): number => p.sessions.filter((s) => s.completed).length;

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

/**
 * The stored record. `completed` needs the whole dialogue sequence and the finish block.
 * Used for a normal end, the 30 minute stop, and an unfinished session left over from an earlier study day.
 */
export function closeSession(a: ActiveSession, now: Date): Session {
  const names: BlockName[] = ["reviews", "new", "dialogue", "practice", "finish"];
  return {
    id: a.id, date: a.day, startedAt: a.startedAt, endedAt: now.toISOString(), n: a.n, dialogueId: a.dialogueId, dialogueDay: a.dialogueDay,
    blocks: names.map((name) => ({ name, seconds: Math.floor(a.ms[name] / 1000) })),
    completed: a.dialogueDone && a.block === "finish", dialogueCompleted: a.dialogueDone,
    ...(a.score ? { questions: a.score } : {}), ...(a.gapScore ? { gaps: a.gapScore } : {}),
    newIntroduced: a.freshPos + (a.block === "new" && a.pending ? 1 : 0), newLimit: a.newLimit, ...(a.newPausedReason ? { newPausedReason: a.newPausedReason } : {}),
  };
}

/** Progress as it will be once today's session is stored. Used to look ahead from the finish screen and past an old session. */
export function withClosed(progress: Progress, day: Day): Progress {
  const a = progress.active;
  if (!a || a.day >= day) return progress;
  return { ...progress, active: null, sessions: [...progress.sessions.filter((s) => s.id !== a.id), closeSession(a, new Date(a.startedAt))] };
}
