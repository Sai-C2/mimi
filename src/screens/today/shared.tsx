import type { AssessmentId, Progress } from "../../types.ts";

export const mb = (bytes: number) => { const v = bytes / 1_000_000; return v >= 10 ? String(Math.round(v)) : v.toFixed(1); };
const utc = (day: string) => new Date(`${day}T12:00:00Z`);
/** "Saturday 26 December" from a study day. */
export const longDay = (day: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(utc(day)).replace(",", "");
/** "26 Dec 2026, 21:04" in local time. */
export const stamp = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
export const ago = (days: number) => (days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`);

export type TestInfo = { name: string; detail: string; minutes: number };
/** Names and rough times. The times are planning estimates, not measurements. */
export const TESTS: Record<AssessmentId, TestInfo> = {
  "base-paper": { name: "Official sample test", detail: "On paper", minutes: 60 },
  "base-audio": { name: "Word check", detail: "100 words, typed by ear", minutes: 25 },
  "base-pairs": { name: "Sound pairs", detail: "160 short words", minutes: 15 },
  "base-dialogue": { name: "New dialogue", detail: "10 questions, then 10 lines to type", minutes: 12 },
  "final-pairs": { name: "Sound pairs", detail: "The same 160 short words", minutes: 15 },
  "final-dialogue": { name: "New dialogue", detail: "10 questions, then 10 lines to type", minutes: 12 },
  "final-audio": { name: "Word check", detail: "Words from sessions 1 to 7, typed by ear", minutes: 8 },
};
export const BASE_IN_APP: AssessmentId[] = ["base-audio", "base-pairs", "base-dialogue"];
export const FINAL_TESTS: AssessmentId[] = ["final-pairs", "final-dialogue", "final-audio"];
export const finished = (p: Progress, id: AssessmentId) => p.assessments.some((a) => a.id === id && a.finishedAt);
export const started = (p: Progress, id: AssessmentId) => p.assessments.some((a) => a.id === id && !a.finishedAt && Object.keys(a.results).length + Object.keys(a.choices ?? {}).length > 0);
/** The official page. It needs a connection, so it is the one link out of the study flow. */
export const JLPT_SAMPLES = "https://www.jlpt.jp/e/samples/sample12.html";
