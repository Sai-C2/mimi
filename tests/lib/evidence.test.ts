import { describe, expect, it } from "vitest";
import { TRAIN_VOICES, type Contrast, type Progress, type Trial } from "../../src/types.ts";
import { addDays } from "../../src/lib/days.ts";
import { evidence, stepsMissing, type MeasureId } from "../../src/lib/measures.ts";
import { testPlan, trialPlan } from "../../src/lib/pairs.ts";
import { roleplayPrompt } from "../../src/lib/roleplay.ts";
import { startSession } from "../../src/lib/session.ts";
import { todayState } from "../../src/lib/today.ts";
import { assessment, baselineDone, dialogue, emptyProgress, makeCourse, session } from "./fixtures.ts";
import { playSession, type Learner } from "./driver.ts";

const course = makeCourse(), D = "2027-01-01", day = (n: number) => addDays(D, n - 1);
const count = <T,>(items: T[]) => { const m = new Map<T, number>(); for (const i of items) m.set(i, (m.get(i) ?? 0) + 1); return m; };
const maxRun = (ids: string[]) => { let best = 0, n = 0; ids.forEach((id, i) => { n = id === ids[i - 1] ? n + 1 : 1; best = Math.max(best, n); }); return best; };
const trials = (contrast: Contrast, right: number, of: number, patch: Partial<Trial> = {}): Trial[] => Array.from({ length: of }, (_, i) =>
  ({ id: `${contrast}${i}`, at: new Date(Date.UTC(2027, 0, 1, 0, 0, i)).toISOString(), contrast, pairId: `${contrast}-1`, voice: "f1", side: "a", correct: i < right, heldOut: false, ms: 900, task: "practice", ...patch }));

describe("minimal pairs", () => {
  const history = [...trials("voicing", 20, 24), ...trials("long", 6, 24), ...trials("sokuon", 12, 24), ...trials("nasal", 24, 24), ...trials("ra-na", 10, 24)];
  it("plans 40 balanced training trials, weakest contrast first", () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const plan = trialPlan(history, course, seed);
      expect(plan).toHaveLength(40);
      expect([...count(plan.map((t) => t.contrast)).entries()]).toEqual([["long", 12], ["ra-na", 10], ["sokuon", 8], ["voicing", 6], ["nasal", 4]]);
      expect(plan.every((t) => TRAIN_VOICES.includes(t.voice))).toBe(true);
      expect(maxRun(plan.map((t) => t.pairId))).toBeLessThan(3);
      expect(plan.filter((t) => t.side === "a")).toHaveLength(20);
      const voices = [...count(plan.map((t) => t.voice)).values()];
      expect(Math.max(...voices) - Math.min(...voices)).toBeLessThanOrEqual(5);
    }
    expect(trialPlan(history, course, 7)).toEqual(trialPlan(history, course, 7));
    expect(trialPlan(history, course, 7)).not.toEqual(trialPlan(history, course, 8));
  });
  it("uses recent training answers only", () => {
    const first = (t: Trial[]) => trialPlan(t, course, 1)[0]!.contrast;
    expect(first([...history, ...trials("nasal", 0, 60, { heldOut: true, voice: "held" })])).toBe("long");
    const improved = trials("long", 24, 24).map((t) => ({ ...t, at: "2027-02-01T00:00:00.000Z" }));
    expect(first([...history, ...improved])).toBe("ra-na");
  });
  it("copes with two pairs", () => {
    const small = { ...course, pairs: course.pairs.slice(0, 2) };
    for (let seed = 0; seed < 50; seed += 1) { const plan = trialPlan([], small, seed); expect(plan).toHaveLength(40); expect(maxRun(plan.map((t) => t.pairId))).toBeLessThan(3); }
  });
  it("tests every word twice, 32 trials per contrast, in the same order for one seed", () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const plan = testPlan(course, seed);
      expect(new Set(plan).size).toBe(160);
      expect([...count(plan.map((x) => x.replace(/-\d+\/.*/, ""))).values()]).toEqual([32, 32, 32, 32, 32]);
      expect([...count(plan.map((x) => x.replace(/\/\d+$/, ""))).values()].every((n) => n === 2)).toBe(true);
      expect(maxRun(plan.map((x) => x.split("/")[0]!))).toBeLessThan(3);
    }
    expect(testPlan(course, 3)).toEqual(testPlan(course, 3));
  });
  it("plays every recording once before any comes back, and gives another seed another order", () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const heard = testPlan(course, seed).map((x) => x.replace(/\/\d+$/, ""));
      expect(new Set(heard.slice(0, 80)).size).toBe(80);
      expect(Math.min(...heard.slice(0, 80).map((x, i) => heard.indexOf(x, i + 1) - i))).toBeGreaterThanOrEqual(65);
      expect(heard.slice(80)).not.toEqual(heard.slice(0, 80));
    }
    const [a, b] = [testPlan(course, "x.base-pairs"), testPlan(course, "x.final-pairs")];
    expect(a).not.toEqual(b); expect([...a].sort()).toEqual([...b].sort());
  });
});

const learner: Learner = { seconds: () => 8, grade: (c) => (c.introducedDay === null ? "again" : "good") };
function play(days: number[], from: Progress = emptyProgress({ assessments: baselineDone() })): Progress {
  return days.reduce((p, n) => playSession(p, course, day(n), new Date(2027, 0, n, 19), learner).progress, from);
}
const status = (p: Progress, on: string) => Object.fromEntries(evidence(p, course, on).measures.map((m) => [m.id, m.status])) as Record<MeasureId, string>;

describe("evidence", () => {
  it("has no data before the first session", () => {
    const e = evidence(emptyProgress(), course, D);
    expect(e.measures.map((m) => [m.value, m.basis, m.status])).toEqual(Array(6).fill([null, null, "no data yet"]));
    expect([e.pilotDay, e.dialogueQuestions, e.listening.met]).toEqual([null, null, 0]);
    expect(e.contrasts.every((c) => c.training === null && c.before === null)).toBe(true);
  });
  const p = play([1, 2, 3, 5, 6, 7, 8, 9, 10, 12, 13, 14]);
  it("counts the 14 day window from the first session", () => {
    const [sessions, length] = evidence(p, course, day(14)).measures;
    expect(sessions).toMatchObject({ value: "12 of 14", status: "met", open: true });
    expect(length).toMatchObject({ status: "met", basis: "12 completed sessions, active time" });
    const few = evidence(play([1, 2]), course, day(2)).measures[0];
    expect(few).toMatchObject({ value: "2 of 14", status: "not met", open: true });
    const late = { ...p, sessions: [...p.sessions, session(day(15))] };
    expect(evidence(late, course, day(15)).measures[0]).toMatchObject({ value: "12 of 14", open: false });
  });
  it("keeps listening, reading and speaking apart, and first answers apart from the 14 day criterion", () => {
    const e = evidence(p, course, day(14));
    expect(e.listening.met).toBeGreaterThan(e.reading.met);
    expect(e.reading.met).toBeGreaterThan(0);
    expect(e.listening.correctOnce).toBeGreaterThan(0);
    expect(e.listening).toMatchObject({ known: 0, tested14: 0 });
    expect(e.dialogueQuestions).toEqual({ right: 18, of: 18 });
  });
  it("judges the day 15 tests with their denominators", () => {
    const with_ = (words: number, a: number, b: number, v0: number, v15: number) => ({ ...p, assessments: [assessment("base-audio", 0, 100), assessment("base-dialogue", a, 10), assessment("base-pairs", v0, 160), assessment("final-audio", words, 20), assessment("final-dialogue", b, 10), assessment("final-pairs", v15, 160)] });
    expect(status(with_(16, 5, 7, 100, 116), day(15))).toMatchObject({ words: "met", dialogue: "met", voice: "met" });
    expect(status(with_(15, 6, 7, 100, 115), day(15))).toMatchObject({ words: "not met", dialogue: "not met", voice: "not met" });
    expect(status(with_(20, 8, 9, 130, 136), day(15))).toMatchObject({ dialogue: "not met", voice: "met" });
    expect(evidence(with_(16, 5, 7, 100, 116), course, day(15)).measures.slice(2, 5).map((m) => [m.value, m.basis])).toEqual([["80%", "16 of 20 words"], ["7 of 10", "Dialogue A was 5 of 10"], ["73%", "116 of 160 trials, day 0 was 63%"]]);
    // An interrupted test is not a result.
    expect(status({ ...p, assessments: [assessment("final-audio", 5, 20, { finishedAt: null })] }, day(15)).words).toBe("no data yet");
  });
  it("counts wrong items once each", () => {
    const issues = ["a", "a", "b", "c"].map((ref, i) => ({ id: String(i), at: "", ref, label: "", note: "", resolved: false }));
    expect(evidence({ ...p, issues }, course, day(9)).measures[5]).toMatchObject({ value: "3 items", status: "not met" });
    expect(evidence({ ...p, issues: issues.slice(0, 3) }, course, day(9)).measures[5]).toMatchObject({ value: "2 items", status: "met" });
  });
  it("shows results per contrast", () => {
    const order = testPlan(course, 1), results = Object.fromEntries(order.map((x) => [x, x.startsWith("long")]));
    const e = evidence({ ...p, trials: trials("long", 6, 24), assessments: [assessment("base-pairs", 0, 0, { order, results })] }, course, day(9));
    expect(e.contrasts.find((c) => c.contrast === "long")).toEqual({ contrast: "long", training: { right: 6, of: 24 }, before: { right: 32, of: 32 }, after: null });
  });
});

describe("Today", () => {
  const state = (p: Progress, on: string) => todayState(p, course, on);
  it("starts with the baseline and resumes it", () => {
    expect(state(emptyProgress(), D)).toEqual({ k: "baseline", next: "base-paper", done: [], resume: false });
    const opened = assessment("base-paper", 0, 0, { finishedAt: null });
    expect(state(emptyProgress({ assessments: [opened] }), D)).toMatchObject({ next: "base-audio", resume: false });
    expect(state(emptyProgress({ assessments: [opened, assessment("base-audio", 3, 100, { finishedAt: null })] }), D)).toMatchObject({ next: "base-audio", resume: true });
    expect(state(emptyProgress({ assessments: baselineDone().slice(0, 2) }), D)).toMatchObject({ next: "base-dialogue", done: ["base-audio", "base-pairs"] });
  });
  it("is ready once the three in-app parts are done, paper or not", () => {
    const t = state(emptyProgress({ assessments: baselineDone() }), D);
    expect(t).toMatchObject({ k: "ready", n: 1, dialogueNumber: 1, dialogueDay: "A", dueCount: 0, newCount: 3, missedDays: 0, lastWasPartial: false, pilotDay: 1 });
    expect(t.k === "ready" && t.minutes.reduce((s, m) => s + m.minutes, 0)).toBe(30);
  });
  it("shows Resume on the same study day and a partial session after it", () => {
    const base = emptyProgress({ assessments: baselineDone() });
    const p = { ...base, active: startSession(base, course, D, new Date(2027, 0, 1, 19)).active };
    expect(state(p, D)).toMatchObject({ k: "resume", minutesLeft: 30 });
    expect(state(p, day(2))).toMatchObject({ k: "ready", n: 1, dialogueDay: "A", lastWasPartial: true, missedDays: 0, pilotDay: 2 });
  });
  it("is done for the day, also a day behind after flying west, and counts missed days", () => {
    const p = play([1, 2, 3]);
    expect(state(p, day(3))).toMatchObject({ k: "done", session: { date: day(3) }, tomorrow: { fresh: 4 } });
    expect(state(p, day(2)).k).toBe("done");
    expect(state(p, day(4))).toMatchObject({ k: "ready", n: 4, dialogueNumber: 2, dialogueDay: "B", missedDays: 0 });
    expect(state(p, day(8))).toMatchObject({ k: "ready", missedDays: 4 });
  });
  it("opens the final assessment on day 15, then goes on", () => {
    const p = play([1, 2, 3]);
    expect(state(p, day(14)).k).toBe("ready");
    expect(state(p, day(15))).toEqual({ k: "final", next: "final-pairs", done: [], resume: false });
    const part = { ...p, assessments: [...p.assessments, assessment("final-pairs", 9, 160), assessment("final-dialogue", 1, 10, { finishedAt: null })] };
    expect(state(part, day(16))).toEqual({ k: "final", next: "final-dialogue", done: ["final-pairs"], resume: true });
    const all = { ...p, assessments: [...p.assessments, ...(["final-pairs", "final-dialogue", "final-audio"] as const).map((id) => assessment(id, 5, 10))] };
    expect(state(all, day(15))).toMatchObject({ k: "ready", n: 4 });
  });
});

it("writes a roleplay prompt with the rules from the spec", () => {
  const d = { ...dialogue("d5", 5, []), setting: "Asking hotel staff for help.", grammar: { title: "て-form, てください", body: [], examples: [], trap: "", source: "", sourceUrl: "" } };
  const text = roleplayPrompt(d);
  for (const part of ["Asking hotel staff for help.", "て-form, てください", "polite Japanese", "N5", "try again first", "at most two corrections", "one short sentence"]) expect(text).toContain(part);
  expect(roleplayPrompt({ ...d, register: "Casual" })).toContain("casual Japanese");
  expect(roleplayPrompt({ ...d, register: "Polite, then casual" })).toContain("then switch to casual");
});

it("counts the steps of a test that a backup does not have, also when it holds more answers", () => {
  const test = (typed: string[], results: string[]) => [{ id: "base-audio" as const, startedAt: "2026-12-26T10:00:00.000Z", finishedAt: null, day: "2026-12-26", order: [], results: Object.fromEntries(results.map((x) => [x, true])), typed: Object.fromEntries(typed.map((x) => [x, "あ"])) }];
  expect(stepsMissing(test(["w1", "w2"], ["w1"]), test(["w1", "w2"], ["w1"]))).toBe(0);
  expect(stepsMissing(test(["w1", "w2"], ["w1", "w2"]), test(["w1", "w2"], ["w1"])), "the meaning of w2").toBe(1);
  expect(stepsMissing(test(["w1"], ["w1"]), test(["w2", "w3", "w4"], ["w2", "w3", "w4"])), "other words").toBe(2);
  const heard = test(["w1"], ["w1"]).map((a) => ({ ...a, choices: { listens: 2 } }));
  expect(stepsMissing(heard, test(["w1"], ["w1"])), "two listens").toBe(2);
  expect(stepsMissing(heard, heard.map((x) => ({ ...x, choices: { skipped: 2 } }))), "heard is not skipped").toBe(2);
  expect(stepsMissing(test(["w1"], ["w1"]), test(["w1"], ["w1"]).map((a) => ({ ...a, results: { w1: false } }))), "another answer").toBe(1);
});
