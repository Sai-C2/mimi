import type { Assessment, AssessmentId, Card, CardType, Contrast, Course, Dialogue, Entry, Pair, Progress, Seg, Sentence, Session, Settings, Token } from "../../src/types.ts";
import { applyGrade, newCard } from "../../src/lib/scheduler.ts";

/** Synthetic, clearly artificial content for tests only. Never ship it and never copy it into the course. */

export const SETTINGS: Settings = { installedAt: null, onboarded: true, audioChecked: true, persisted: null, lastBackupAt: null, backupSnoozedAt: null, micAsked: false, contentVersion: "test" };
export const emptyProgress = (patch: Partial<Progress> = {}): Progress => ({ cards: [], reviews: [], trials: [], sessions: [], assessments: [], issues: [], settings: SETTINGS, active: null, ...patch });

export function sentence(audio: string, words: string[] = [], text = `テスト ${audio}。`): Sentence {
  const segs: Seg[] = [{ t: text }];
  const tokens: Token[] = [...words.map((word) => ({ segs: [{ t: word }], word })), { segs }];
  return { segs, tokens, ja: text, kana: text, en: "This is a test.", origin: "other", sourceRef: "test fixture", audio };
}
export function entry(id: string, patch: Partial<Entry> = {}): Entry {
  const written = patch.written ?? "予約", reading = patch.readings?.[0] ?? "よやく";
  return {
    id, written, readings: [reading], segs: [{ t: written, r: reading }], pos: "noun", origin: "wago", meaning: `meaning ${id}`, context: `situation ${id}`,
    example: sentence(`example/${id}`), audio: { word: [`word/${id}/f1`, `word/${id}/m2`], example: `example/${id}` },
    active: true, lesson: 1, hasKanji: true, jmdict: { seq: 0, sense: 0 }, checks: {}, ...patch,
  };
}
export function dialogue(id: string, lesson: number, words: string[], questions = 3): Dialogue {
  return {
    id, lesson, title: `Dialogue ${id}`, setting: "Two people talk.", register: "Polite", speakers: { a: { name: "A", voice: "f1" }, b: { name: "B", voice: "m1" } },
    lines: Array.from({ length: 6 }, (_, i) => ({ ...sentence(`line/${id}/${i}`, words.filter((_, k) => k % 6 === i)), speaker: i % 2 ? "b" : "a" })),
    questions: Array.from({ length: questions }, (_, i) => ({ q: `Question ${i + 1}`, options: ["x", "y", "z"], answer: i % 3, why: "Because." })),
    gaps: Array.from({ length: 5 }, (_, i) => ({ before: [{ t: "あ" }], after: [{ t: "い" }], options: ["に", "で", "へ"], optionReadings: ["に", "で", "へ"], answer: i % 3, full: sentence(`gap/${id}/${i}`), why: "Because." })),
  };
}
const CONTRASTS: Contrast[] = ["voicing", "long", "sokuon", "nasal", "ra-na"];
export const testPairs = (): Pair[] => CONTRASTS.flatMap((contrast) => Array.from({ length: 8 }, (_, i) => ({
  id: `${contrast}-${i + 1}`, contrast, samePitch: true, a: { kana: "か", written: "か", meaning: "a", accent: 0 }, b: { kana: "が", written: "が", meaning: "b", accent: 0 },
})));
/**
 * A course of any size. Words are dealt evenly over the lessons. Defaults follow the authored word list roughly:
 * 80% of words have kanji, 60% have a speaking card.
 */
export function makeCourse({ words = 100, dialogues = 7, kanji = 0.8, active = 0.6 }: { words?: number; dialogues?: number; kanji?: number; active?: number } = {}): Course {
  const per = Math.ceil(words / dialogues);
  const every = (i: number, share: number) => Math.floor((i + 1) * share) > Math.floor(i * share);
  const entries = Array.from({ length: words }, (_, i) => entry(`w${String(i + 1).padStart(4, "0")}`, { lesson: Math.floor(i / per) + 1, hasKanji: every(i, kanji), active: every(i * 7 % words, active) }));
  const of = (lesson: number) => entries.filter((e) => e.lesson === lesson).map((e) => e.id);
  return {
    contentVersion: "test", entries, pairs: testPairs(), credits: [],
    dialogues: Array.from({ length: dialogues }, (_, i) => dialogue(`d${i + 1}`, i + 1, of(i + 1))),
    tests: { a: dialogue("ta", 0, [], 10), b: dialogue("tb", 0, [], 10) },
  };
}
export function assessment(id: AssessmentId, right: number, of: number, patch: Partial<Assessment> = {}): Assessment {
  const order = Array.from({ length: of }, (_, i) => `item${i}`);
  return { id, startedAt: "2027-01-01T01:00:00.000Z", finishedAt: "2027-01-01T02:00:00.000Z", day: "2027-01-01", order, results: Object.fromEntries(order.map((x, i) => [x, i < right])), ...patch };
}
/** The three in-app baseline parts, finished. No word was heard correctly. */
export const baselineDone = (): Assessment[] => [assessment("base-audio", 0, 100), assessment("base-pairs", 100, 160), assessment("base-dialogue", 3, 10)];
export function session(date: string, patch: Partial<Session> = {}): Session {
  return {
    id: `s-${date}`, date, startedAt: `${date}T10:00:00.000Z`, endedAt: `${date}T10:30:00.000Z`, n: 1, dialogueId: "d1", dialogueDay: "A",
    blocks: [{ name: "reviews", seconds: 540 }, { name: "new", seconds: 180 }, { name: "dialogue", seconds: 600 }, { name: "practice", seconds: 360 }, { name: "finish", seconds: 60 }],
    completed: true, dialogueCompleted: true, newIntroduced: 3, newLimit: 3, ...patch,
  };
}
/** A card introduced on `day` with a first pass, due when the scheduler says. */
export const learnedCard = (e: Entry, type: CardType, day: string): Card => applyGrade(newCard(e, type, day, `${day}T12:00:00.000Z`), "good", day);
