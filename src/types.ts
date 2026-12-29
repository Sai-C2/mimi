/** Shared contracts. Spec section 6 plus the documented extensions. Change only with care: every module depends on this file. */

/* ───────── Course content (read-only) ───────── */

/** One run of text. `r` is the reading when `t` contains kanji. */
export type Seg = { t: string; r?: string };
/** A tappable word inside a sentence. */
export type Token = { segs: Seg[]; /** course entry id */ word?: string; /** note for an N5 word outside the 100 */ note?: { written: string; reading: string; meaning: string } };
/** `segs` contains " " segments between phrases: keep them in kana view, drop them in kanji view. */
export type Sentence = { segs: Seg[]; tokens: Token[]; ja: string; kana: string; en: string; origin: "tatoeba" | "ai" | "other"; sourceRef: string; audio: string; slow?: string };

export type EntryCheck = { source: string; passed: boolean };
export type Entry = {
  id: string; written: string; readings: string[]; /** Rare readings: right when typed, never shown or played. */ typedOnly?: string[]; segs: Seg[]; pos: string;
  origin: "wago" | "kango" | "loan"; loanFrom?: string;
  meaning: string; context: string;
  forms?: { polite: string; plain: string };
  chinese?: { simp: string; trad: string; mandarin: string[]; cantonese: string[]; relation: "same" | "partial" | "false-friend"; note: string };
  onyomi?: { kanji: string; reading: string }[];
  example: Sentence;
  /** Model played after a `say` card. Defaults to the example. */
  say?: Sentence;
  audio: { word: string[]; example: string };
  active: boolean; lesson: number; hasKanji: boolean;
  jmdict: { seq: number; sense: number };
  checks: Record<string, EntryCheck>;
};
export type Question = { q: string; options: string[]; answer: number; why: string };
export type Gap = { before: Seg[]; after: Seg[]; options: string[]; optionReadings: string[]; answer: number; full: Sentence; why: string };
export type GrammarNote = { title: string; body: string[]; examples: Sentence[]; trap: string; source: string; sourceUrl: string };
export type Line = Sentence & { speaker: string };
export type Dialogue = {
  id: string; lesson: number; title: string; setting: string; register: string;
  speakers: Record<string, { name: string; voice: string }>;
  lines: Line[]; questions: Question[]; gaps: Gap[]; grammar?: GrammarNote;
};
export type Contrast = "voicing" | "long" | "sokuon" | "nasal" | "ra-na";
export type PairWord = { kana: string; written: string; meaning: string; accent: number };
export type Pair = { id: string; contrast: Contrast; a: PairWord; b: PairWord; samePitch: boolean };
export type VoiceId = "f1" | "f2" | "m1" | "m2" | "held";
export const TRAIN_VOICES: VoiceId[] = ["f1", "f2", "m1", "m2"];
export const HELD_OUT_VOICE: VoiceId = "held";
/** Audio id for one word of a pair. */
export const pairAudio = (pairId: string, side: "a" | "b", voice: VoiceId) => `pair/${pairId}/${side}/${voice}`;

export type Course = {
  contentVersion: string; entries: Entry[]; dialogues: Dialogue[]; tests: { a: Dialogue; b: Dialogue }; pairs: Pair[];
  credits: { name: string; use: string; licence: string; url: string }[];
};
/** audio id -> file. `file` is relative to the site root and content-hashed. */
export type AudioManifest = { engine: string; items: Record<string, { file: string; ms: number; bytes: number; sha256: string; voice: string; reading: string }> };

/* ───────── Progress (IndexedDB) ───────── */

export type CardType = "ear" | "eye" | "say";
export type Grade = "again" | "good";
/** Study days are local calendar days that start at 4 a.m., as "YYYY-MM-DD". */
export type Day = string;
export type FsrsState = { due: string; stability: number; difficulty: number; scheduled_days: number; reps: number; lapses: number; state: number; last_review?: string };
export type Card = {
  id: string; entryId: string; type: CardType; fsrs: FsrsState | null; suspended: boolean; unlockedAt: string;
  /** Study day the card becomes available. */ unlockDay: Day;
  /** null until introduced. */ introducedDay: Day | null; lastDay: Day | null; dueDay: Day | null;
};
export type Review = {
  id: string; cardId: string; at: string; grade: Grade; ms: number; replays: number; typed?: string;
  day: Day; /** Days since this card's previous review, null for the first. */ gap: number | null; first: boolean; sessionId: string;
};
export type Trial = { id: string; at: string; contrast: Contrast; pairId: string; voice: VoiceId; side: "a" | "b"; correct: boolean; heldOut: boolean; ms: number; task: string };

export type BlockName = "reviews" | "new" | "dialogue" | "practice" | "finish";
export type Session = {
  id: string; date: Day; startedAt: string; endedAt: string; n: number; dialogueId: string; dialogueDay: "A" | "B";
  blocks: { name: BlockName; seconds: number }[]; completed: boolean; dialogueCompleted: boolean;
  questions?: { correct: number; total: number }; /** Day B. Sessions from before 29 December 2026 have none. */ gaps?: { correct: number; total: number }; newIntroduced: number; newLimit: number; newPausedReason?: string;
};

export type PracticeKind = "pairs" | "dictation" | "shadowing";
export type DialogueStepA = "listen1" | "listen2" | "questions" | "kana" | "listen3" | "kanji";
export type DialogueStepB = "listen1" | "gaps" | "shadow";
export type DialogueStep = DialogueStepA | DialogueStepB;

/** What the session screen must show now. Derived by currentStep(); never stored. */
export type Step =
  | { k: "card"; phase: "review" | "new" | "reask"; cardId: string; index: number; total: number; /** Already graded and still on screen: show the feedback, then send `next`. */ graded?: boolean }
  | { k: "practice"; phase: "ear2" | "practice"; kind: PracticeKind; dialogueId: string }
  | { k: "replay"; dialogueId: string }
  | { k: "dialogue"; dialogueId: string; day: "A" | "B"; step: DialogueStep }
  /** Dialogue steps are finished but the protected ten minutes are not over. */
  | { k: "stay"; dialogueId: string; day: "A" | "B"; remainingMs: number }
  | { k: "summary" };

export type ActiveSession = {
  id: string; day: Day; n: number; startedAt: string; dialogueId: string; dialogueDay: "A" | "B";
  block: BlockName; /** Active foreground milliseconds in each block. */ ms: Record<BlockName, number>;
  reviews: string[]; reviewPos: number; /** After the reviews: second ear task, then replaying an earlier dialogue. */ fill: "none" | "ear2" | "replay" | "done"; ear2: PracticeKind; replayId: string | null;
  fresh: string[]; freshPos: number; newLimit: number; newPausedReason?: string;
  dialogueStep: number; dialogueDone: boolean; answers: (number | null)[]; gapAnswers: (number | null)[]; shadowLine: number;
  practice: PracticeKind; practiceDone: boolean; /** Items finished inside pairs or dictation, so a reload resumes. */ practicePos: number;
  misses: string[]; reaskPos: number;
  /** Card graded with advance=false and still on screen. `next` clears it. After a reload, send `next` for it. */ pending?: string | null;
  /** First answers to the Day A questions, kept by the reducer. */ score?: { correct: number; total: number };
  /** The same for the Day B gaps. */ gapScore?: { correct: number; total: number };
  ended: null | "complete" | "incomplete";
};
export type SessionEvent =
  | { e: "tick"; ms: number }
  /** advance=false records the grade and keeps the card on screen until `next`. */
  | { e: "graded"; cardId: string; grade: Grade; advance?: boolean }
  | { e: "next"; cardId: string }
  | { e: "reasked"; cardId: string }
  | { e: "cardGone"; cardId: string }
  | { e: "fillDone" }
  | { e: "answer"; index: number; choice: number }
  | { e: "gap"; index: number; choice: number }
  | { e: "shadowLine"; index: number }
  /** Moves to the next dialogue step. Pass `from` (the step on screen) so a double tap cannot skip one. */
  | { e: "dialogueStep"; from?: DialogueStep }
  | { e: "leaveDialogue" }
  | { e: "practicePos"; pos: number }
  | { e: "practiceDone" }
  | { e: "finish" };

export type AssessmentId = "base-paper" | "base-audio" | "base-pairs" | "base-dialogue" | "final-pairs" | "final-dialogue" | "final-audio";
export type Assessment = {
  id: AssessmentId; startedAt: string; finishedAt: string | null; day: Day;
  /** Fixed at the start so an interrupted test resumes in the same order. */ order: string[];
  /** Per item: true correct, false wrong. For dialogues `choices` holds the raw answers. */ results: Record<string, boolean>; choices?: Record<string, number>;
  /** What was typed by ear: per word id, or "line0", "line1" and so on in the dialogue tests. "" means "I can't tell". It is measured apart and never decides `results`. */ typed?: Record<string, string>;
  note?: string;
};
export type Issue = { id: string; at: string; ref: string; label: string; note: string; cardId?: string; resolved: boolean };
export type Settings = {
  installedAt: string | null; onboarded: boolean; audioChecked: boolean; persisted: boolean | null;
  lastBackupAt: string | null; backupSnoozedAt: string | null; micAsked: boolean; contentVersion: string;
  /** Sound effects. Unset means on. */ effects?: boolean;
  /** Mimi's own Japanese keyboard. Unset means on. */ keys?: boolean;
};
/** Everything stored about the learner. */
export type Progress = {
  cards: Card[]; reviews: Review[]; trials: Trial[]; sessions: Session[]; assessments: Assessment[]; issues: Issue[]; settings: Settings; active: ActiveSession | null;
};
export const SCHEMA_VERSION = 1;
export type Backup = Progress & { app: "jp"; schemaVersion: number; contentVersion: string; exportedAt: string; sha256: string };
