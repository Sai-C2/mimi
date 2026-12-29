import type { ActiveSession, Assessment, AssessmentId, Backup, Course, Grade, Progress, Session, SessionEvent, Settings, Step, Trial } from "../types.ts";

export type Route = "today" | "progress" | "settings" | "session" | "assessment";

export type OfflineState = { status: "unsupported" | "starting" | "downloading" | "ready" | "error"; done: number; total: number; bytesDone: number; bytesTotal: number; error?: string; updateReady: boolean; version: string };

/** What today looks like. Derived in src/lib/today.ts. */
export type TodayState =
  | { k: "baseline"; next: AssessmentId; done: AssessmentId[]; resume: boolean }
  | { k: "final"; next: AssessmentId; done: AssessmentId[]; resume: boolean }
  | { k: "resume"; active: ActiveSession; minutesLeft: number }
  | { k: "ready"; n: number; dialogueDay: "A" | "B"; dialogueNumber: number; dueCount: number; newCount: number; newPausedReason?: string; missedDays: number; lastWasPartial: boolean; pilotDay: number; minutes: { block: string; label: string; minutes: number }[] }
  | { k: "done"; session: Session; tomorrow: { due: number; fresh: number; minutes: number } };

export type NewTrial = Omit<Trial, "at">;
/** Passed to every screen. `progress` is a fresh object after each change, so components can compare by reference. */
export type App = {
  course: Course; progress: Progress; route: Route; offline: OfflineState; today: TodayState; step: Step | null;
  assessmentId: AssessmentId | null;
  /** Current study day. */ day: string;
  actions: {
    go(route: Route): void;
    startSession(): Promise<void>;
    /** Records the one review for this showing and moves the session on, in one transaction. A second call for the same showing is ignored. Pass advance=false to keep the card on screen; then call `next()`. Resolves to whether this showing has its review on disk: on false, show no answer and let the learner try again. */
    grade(cardId: string, grade: Grade, info: { ms: number; replays: number; typed?: string }, advance?: boolean): Promise<boolean>;
    next(cardId: string): Promise<void>;
    event(e: SessionEvent): Promise<void>;
    /** Stores a practice trial and moves the task to item `pos`, in one write. `id` names the planned attempt, so one question never has two trials. Resolves to whether it is on disk: on false, show no verdict and let the learner send the same answer again. */
    trial(t: NewTrial, pos: number): Promise<boolean>;
    startAssessment(id: AssessmentId): Promise<void>;
    /** Resolves to whether it was stored. On false the previous record stands. A pair test hands over its trial too, in the same write. */
    saveAssessment(a: Assessment, trial?: NewTrial): Promise<boolean>;
    /** Suspends the card when there is one, and logs the note. Resolves to whether it was stored. */
    report(ref: string, label: string, note: string, cardId?: string): Promise<boolean>;
    resolveIssue(id: string): Promise<void>;
    saveSettings(patch: Partial<Settings>): Promise<void>;
    exportBackup(): Promise<{ ok: boolean; message: string }>;
    previewBackup(file: File): Promise<{ ok: true; backup: Backup; summary: { exportedAt: string; cards: number; reviews: number; sessions: number; trials: number; answers: number } } | { ok: false; message: string }>;
    restoreBackup(b: Backup): Promise<{ ok: boolean; message: string }>;
    retryOffline(): void;
  };
};
