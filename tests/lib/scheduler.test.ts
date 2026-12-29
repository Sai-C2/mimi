import { describe, expect, it } from "vitest";
import type { Card, Grade, Progress, Review } from "../../src/types.ts";
import { addDays, diffDays } from "../../src/lib/days.ts";
import { applyGrade, dueList, isKnown, makeReview, medianSeconds, newCard, newLimit, planNew, recall, unlockAfter, unseenWords, workload } from "../../src/lib/scheduler.ts";
import { assessment, baselineDone, emptyProgress, entry, learnedCard, makeCourse, session } from "./fixtures.ts";
import { playSession, type Learner } from "./driver.ts";

const D = "2027-01-01";
const day = (n: number) => addDays(D, n - 1);
const review = (cardId: string, on: string, seconds: number, i: number, patch: Partial<Review> = {}): Review =>
  ({ id: `s-${on}-${i}:${cardId}`, cardId, at: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(), grade: "good", ms: seconds * 1000, replays: 0, day: on, gap: 3, first: false, sessionId: `s-${on}-${i}`, ...patch });
const timed = (seconds: number, n = 100) => Array.from({ length: n }, (_, i) => review("old:ear", "2026-01-01", seconds, i));
/** Cards of n different words, all due on day D. */
const due = (n: number): Card[] => Array.from({ length: n }, (_, i) => ({ ...learnedCard(entry(`due${i}`), "ear", "2026-11-01"), dueDay: D }));
const completed = (n: number) => Array.from({ length: n }, (_, i) => session(addDays("2026-01-01", i), { n: i + 1 }));

describe("one card", () => {
  it("gives 1, 3, 8 and 22 days for Again, Good, Good, Good", () => {
    let c = newCard(entry("w1"), "ear", D, "");
    let on = D;
    const gaps = (["again", "good", "good", "good"] as Grade[]).map((g) => { c = applyGrade(c, g, on); const n = diffDays(on, c.dueDay!); on = c.dueDay!; return n; });
    expect(gaps).toEqual([1, 3, 8, 22]);
    expect(c.introducedDay).toBe(D);
  });
  it("predicts less recall as days pass and never schedules the same day", () => {
    const c = learnedCard(entry("w1"), "ear", D);
    expect(recall(c, day(2))).toBeGreaterThan(recall(c, day(20)));
    expect(applyGrade(c, "again", c.dueDay!).dueDay! > c.dueDay!).toBe(true);
  });
  it("survives a phone that is a day behind the last review", () => {
    const c = learnedCard(entry("w1"), "ear", day(5));
    const again = applyGrade(c, "good", day(4));
    expect(again.lastDay).toBe(day(5));
    expect(again.dueDay! > day(5)).toBe(true);
  });
  it("calls a card known only after a pass with a 14 day gap", () => {
    expect(isKnown("a", [review("a", D, 5, 1, { gap: 13 }), review("a", D, 5, 2, { gap: 14, grade: "again" }), review("b", D, 5, 3, { gap: 30 })])).toBe(false);
    expect(isKnown("a", [review("a", D, 5, 1, { gap: 14 })])).toBe(true);
  });
});

describe("siblings and order", () => {
  it("shows one card per word, the one with the lowest predicted recall, and sorts by recall", () => {
    const e = entry("w1"), f = entry("w2");
    const old = learnedCard(e, "ear", "2026-10-01"), newer = learnedCard(e, "eye", "2026-12-01"), other = learnedCard(f, "ear", "2026-11-01");
    const list = dueList([newer, other, old], [], day(60));
    expect(list.map((c) => c.id)).toEqual(["w1:ear", "w2:ear"]);
    expect(recall(list[0]!, day(60))).toBeLessThan(recall(list[1]!, day(60)));
  });
  it("skips a word that already had a card today, in both directions", () => {
    const e = entry("w1");
    const ear = { ...learnedCard(e, "ear", "2026-10-01"), dueDay: D }, eye = newCard(e, "eye", D, "");
    const course = makeCourse({ words: 0, dialogues: 7 });
    course.entries.push(e);
    // The ear card is due, so the unlocked eye card waits.
    expect(planNew(emptyProgress({ cards: [ear, eye] }), course, D, "d1").cards).toEqual([]);
    // The eye card was introduced today, so the due ear card waits.
    expect(dueList([ear, applyGrade(eye, "good", D)], [], D)).toEqual([]);
    expect(dueList([ear], [review("w1:ear", D, 5, 1)], D)).toEqual([]);
  });
  it("leaves out suspended cards", () => {
    expect(dueList([{ ...due(1)[0]!, suspended: true }], [], D)).toEqual([]);
  });
});

describe("unlocking", () => {
  const pass = (card: Card, on: string, grade: Grade = "good") => makeReview(card, { sessionId: `s-${on}`, day: on, at: "", grade, ms: 1, replays: 0 });
  const seen = (type: "ear" | "eye", e = entry("w1")) => applyGrade(newCard(e, type, D, ""), "again", D);
  it("opens eye the day after a later ear pass, then say after eye", () => {
    const e = entry("w1");
    expect(unlockAfter(newCard(e, "ear", D, ""), e, pass(newCard(e, "ear", D, ""), D), [], "")).toEqual([]);
    expect(unlockAfter(seen("ear"), e, pass(seen("ear"), day(2), "again"), [], "")).toEqual([]);
    expect(unlockAfter(seen("ear"), e, pass(seen("ear"), day(2)), [], "")).toMatchObject([{ id: "w1:eye", unlockDay: day(3), introducedDay: null }]);
    expect(unlockAfter(seen("eye"), e, pass(seen("eye"), day(4)), [], "")).toMatchObject([{ id: "w1:say", unlockDay: day(5) }]);
    expect(unlockAfter(seen("ear"), e, pass(seen("ear"), day(2)), [newCard(e, "eye", D, "")], "")).toEqual([]);
  });
  it("respects kanji and the active tag", () => {
    const kana = entry("w1", { hasKanji: false }), quiet = entry("w1", { active: false }), both = entry("w1", { hasKanji: false, active: false });
    expect(unlockAfter(seen("ear", kana), kana, pass(seen("ear"), day(2)), [], "")).toMatchObject([{ id: "w1:say" }]);
    expect(unlockAfter(seen("ear", both), both, pass(seen("ear"), day(2)), [], "")).toEqual([]);
    expect(unlockAfter(seen("eye", quiet), quiet, pass(seen("eye"), day(2)), [], "")).toEqual([]);
  });
});

describe("workload control", () => {
  it("estimates 8 seconds until ten valid timings exist, then takes the median of the last 100", () => {
    expect(medianSeconds([])).toBe(8);
    expect(medianSeconds(timed(20, 9))).toBe(8);
    expect(medianSeconds(timed(20, 10))).toBe(20);
    expect(medianSeconds([...timed(20, 10), ...Array.from({ length: 50 }, (_, i) => review("x", D, 61, 200 + i))])).toBe(20);
    expect(medianSeconds([...timed(30, 100), ...Array.from({ length: 100 }, (_, i) => review("x", D, 5, 200 + i))].reverse())).toBe(5);
    expect(medianSeconds([...timed(8, 20), ...Array.from({ length: 60 }, (_, i) => review("x", D, 40, 200 + i, { first: true }))])).toBe(8);
  });
  it.each([[0, 3], [2, 3], [3, 4], [8, 5], [9, 6], [30, 6]])("after %i completed sessions the limit at 8 seconds is %i", (n, limit) => {
    expect(newLimit(emptyProgress({ sessions: completed(n) }), D)).toEqual({ limit, ceiling: 6 });
  });
  it.each([[5, 7], [8, 6], [9, 6], [12, 4], [15, 3], [54, 1]])("at %i seconds the ceiling is %i", (seconds, ceiling) => {
    expect(newLimit(emptyProgress({ sessions: completed(40), reviews: timed(seconds) }), D)).toEqual({ limit: ceiling, ceiling });
  });
  it("does not count unfinished sessions", () => {
    expect(newLimit(emptyProgress({ sessions: completed(9).map((s) => ({ ...s, completed: false })) }), D).limit).toBe(3);
  });
  it("stops new prompts only when the due queue is over nine minutes", () => {
    const at = (n: number, seconds: number) => newLimit(emptyProgress({ cards: due(n), reviews: timed(seconds) }), D);
    expect(at(36, 15)).toEqual({ limit: 3, ceiling: 3 });
    expect(at(37, 15)).toEqual({ limit: 0, ceiling: 3, reason: "Reviews would take more than nine minutes today, so there are no new prompts." });
    // Slow speed alone does not force zero.
    expect(at(5, 15).limit).toBe(3);
    expect(at(67, 8).limit).toBe(3);
    expect(at(68, 8).limit).toBe(0);
  });
});

describe("new prompts", () => {
  const course = makeCourse();
  it("puts unlocked cards first and keeps at least one new word", () => {
    const waiting = course.entries.slice(0, 10).map((e) => newCard(e, "eye", D, ""));
    const ears = course.entries.slice(0, 10).map((e) => ({ ...learnedCard(e, "ear", "2026-12-20"), dueDay: day(9) }));
    const { cards, limit } = planNew(emptyProgress({ cards: [...waiting, ...ears] }), course, D, "d1");
    expect(limit).toBe(3);
    expect(cards.map((c) => c.type)).toEqual(["eye", "ear", "eye"]);
    // Words follow the order in which the dialogue uses them. The fixture's first line holds words 1, 7 and 13.
    expect(cards[1]!.entryId).toBe("w0013");
  });
  it("takes words from today's dialogue first and leaves out words heard on day 0", () => {
    const p = emptyProgress({ assessments: [assessment("base-audio", 0, 0, { order: ["w0031", "w0032"], results: { w0031: true, w0032: false } })] });
    const words = unseenWords(p, course, "d3");
    expect(words[0]!.lesson).toBe(3);
    expect(words.slice(0, 15).some((e) => e.lesson !== 3)).toBe(true);
    expect(words.map((e) => e.id)).not.toContain("w0031");
    expect(words.map((e) => e.id)).toContain("w0032");
    expect(words).toHaveLength(99);
  });
  it("keeps a word whose meaning was only guessed", () => {
    const typed = { w0031: course.entries.find((e) => e.id === "w0031")!.readings[0]!, w0032: "", w0033: "ぱぴぷ" }, results = { w0031: true, w0032: true, w0033: true, w0034: true };
    const left = unseenWords(emptyProgress({ assessments: [assessment("base-audio", 0, 0, { order: Object.keys(results), results, typed })] }), course, "d3").map((e) => e.id);
    // w0034 was answered before Mimi asked for the sound.
    expect(["w0031", "w0032", "w0033", "w0034"].filter((id) => left.includes(id))).toEqual(["w0032", "w0033"]);
  });
  it("says so when no unseen word is left", () => {
    const p = emptyProgress({ cards: course.entries.map((e) => ({ ...learnedCard(e, "ear", "2026-12-30"), dueDay: day(20) })) });
    expect(planNew(p, course, D, "d1")).toEqual({ cards: [], limit: 3, reason: "No unseen words are left in this course." });
  });
  it("offers a planned word again when time ran out before it was shown", () => {
    const stored = newCard(course.entries[0]!, "ear", D, "stored");
    expect(planNew(emptyProgress({ cards: [stored] }), course, day(2), "d1").cards[0]).toBe(stored);
  });
  it("estimates tomorrow", () => {
    expect(workload(emptyProgress({ cards: due(10) }), course, D)).toEqual({ due: 10, fresh: 3, minutes: 4 });
  });
});

/** Spec section 9. Every interval comes from the scheduler through whole sessions. */
describe("worked example 予約", () => {
  const course = makeCourse({ words: 0 });
  course.entries.push(entry("yoyaku", { hasKanji: true, active: true }));
  // Graded as in the table: ear missed on day 1, eye missed on day 3, everything else right.
  const learner: Learner = { seconds: () => 8, grade: (c) => (c.introducedDay === null && c.type !== "say" ? "again" : "good") };
  const log: { n: number; card: string; grade: Grade; due: number }[] = [];
  let p: Progress = emptyProgress({ assessments: baselineDone() });
  const unlocked: Record<string, number> = {};
  for (let n = 1; n <= 16; n += 1) {
    const r = playSession(p, course, day(n), new Date(2027, 0, n, 19), learner);
    p = r.progress;
    for (const s of r.shown) log.push({ n, card: s.card.type, grade: s.review.grade, due: diffDays(day(n), p.cards.find((c) => c.id === s.card.id)!.dueDay!) });
    for (const c of p.cards) unlocked[c.type] ??= diffDays(D, c.unlockDay) + 1;
  }
  it("follows the table day by day", () => {
    expect(log.slice(0, 6)).toEqual([
      { n: 1, card: "ear", grade: "again", due: 1 },
      { n: 2, card: "ear", grade: "good", due: 3 },
      { n: 3, card: "eye", grade: "again", due: 1 },
      { n: 4, card: "eye", grade: "good", due: 3 },
      { n: 5, card: "ear", grade: "good", due: 8 },
      { n: 6, card: "say", grade: "good", due: log[5]!.due },
    ]);
    expect(unlocked).toEqual({ ear: 1, eye: 3, say: 5 });
    expect(log).toContainEqual({ n: 13, card: "ear", grade: "good", due: 22 });
  });
  it("shows one card a day at most, and the word is not known yet", () => {
    expect(new Set(log.map((l) => l.n)).size).toBe(log.length);
    expect(isKnown("yoyaku:ear", p.reviews)).toBe(false);
  });
});
