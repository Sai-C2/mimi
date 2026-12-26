import type { ActiveSession, Assessment, Card, Issue, Progress, Review, Session, Trial } from "../../src/types.ts";

export const card = (id: string, dueDay: string | null, over: Partial<Card> = {}): Card => ({
  id, entryId: id.split(":")[0], type: "ear", suspended: false, unlockedAt: "2026-12-20T09:00:00.000Z", unlockDay: "2026-12-20", introducedDay: dueDay && "2026-12-20", lastDay: dueDay && "2026-12-21", dueDay,
  fsrs: dueDay ? { due: `${dueDay}T12:00:00.000Z`, stability: 3.1262, difficulty: 5.31457783, scheduled_days: 3, reps: 2, lapses: 0, state: 2, last_review: "2026-12-21T12:00:00.000Z" } : null, ...over,
});
export const review = (id: string, over: Partial<Review> = {}): Review => ({
  id, cardId: "w001:ear", at: "2026-12-21T09:01:00.000Z", grade: "good", ms: 5400, replays: 1, day: "2026-12-21", gap: null, first: true, sessionId: "s1", ...over,
});
const active: ActiveSession = {
  id: "s2", day: "2026-12-22", n: 2, startedAt: "2026-12-22T09:00:00.000Z", dialogueId: "d1", dialogueDay: "B", block: "dialogue", ms: { reviews: 61000, new: 90000, dialogue: 1200, practice: 0, finish: 0 },
  reviews: ["w001:ear"], reviewPos: 1, fill: "done", ear2: "pairs", replayId: null, fresh: ["w002:ear"], freshPos: 1, newLimit: 3, dialogueStep: 1, dialogueDone: false,
  answers: [], gapAnswers: [0, null, null, null, null], shadowLine: 0, practice: "dictation", practiceDone: false, practicePos: 0, misses: ["w002:ear"], reaskPos: 0, ended: null,
};
const session: Session = {
  id: "s1", date: "2026-12-21", startedAt: "2026-12-21T09:00:00.000Z", endedAt: "2026-12-21T09:29:00.000Z", n: 1, dialogueId: "d1", dialogueDay: "A", blocks: [{ name: "reviews", seconds: 60 }, { name: "dialogue", seconds: 600 }],
  completed: true, dialogueCompleted: true, questions: { correct: 2, total: 3 }, newIntroduced: 3, newLimit: 3,
};
const trial: Trial = { id: "t1", at: "2026-12-21T09:20:00.000Z", contrast: "long", pairId: "long-1", voice: "f1", side: "b", correct: false, heldOut: false, ms: 1800, task: "s1" };
const assessments: Assessment[] = [
  { id: "base-paper", startedAt: "2026-12-20T08:00:00.000Z", finishedAt: "2026-12-20T08:01:00.000Z", day: "2026-12-20", order: [], results: {}, note: "Reading 20 of 34" },
  { id: "base-audio", startedAt: "2026-12-20T08:10:00.000Z", finishedAt: null, day: "2026-12-20", order: ["w001", "w002"], results: { w001: true }, choices: { w001: 2 }, typed: { w001: "よやっく" } },
  { id: "base-pairs", startedAt: "2026-12-20T09:00:00.000Z", finishedAt: null, day: "2026-12-20", order: ["long-1/a/1", "long-1/b/1"], results: { "long-1/a/1": true } },
];
const issue: Issue = { id: "i1", at: "2026-12-21T09:25:00.000Z", ref: "w003", label: "予約", note: "Sounds odd, “quotes” and 日本語", cardId: "w003:ear", resolved: false };

/** One of everything, including an interrupted test and a session in progress. */
export const fullProgress = (): Progress => structuredClone({
  cards: [card("w001:ear", "2026-12-24"), card("w001:eye", null, { type: "eye" }), card("w002:ear", "2026-12-25"), card("w003:ear", "2026-12-26", { suspended: true })],
  reviews: [review("s1:w001:ear"), review("s1:w002:ear", { cardId: "w002:ear", at: "2026-12-21T09:02:00.000Z", grade: "again", typed: "よやっく" })],
  trials: [trial], sessions: [session], assessments, issues: [issue], active,
  settings: { installedAt: "2026-12-20T07:00:00.000Z", onboarded: true, audioChecked: true, persisted: false, lastBackupAt: null, backupSnoozedAt: null, micAsked: true, contentVersion: "c1" },
});
