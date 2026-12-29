import { describe, expect, it } from "vitest";
import type { ActiveSession, SessionEvent, Step } from "../../src/types.ts";
import { addDays } from "../../src/lib/days.ts";
import { blockRemaining, closeSession, currentStep, dictationPool, nextDialogue, reduce, startSession, STEPS_A, STEPS_B, TOTAL_MS, totalRemaining } from "../../src/lib/session.ts";
import { baselineDone, emptyProgress, learnedCard, makeCourse, session } from "./fixtures.ts";
import { playSession, type Learner } from "./driver.ts";

const D = "2027-01-01", now = new Date(2027, 0, 1, 19), MIN = 60_000;
const course = makeCourse();
const done = (n: number) => Array.from({ length: n }, (_, i) => session(addDays("2026-11-01", i), { n: i + 1, dialogueId: `d${(i >> 1) % 7 + 1}`, dialogueDay: i % 2 ? "B" : "A" }));
const withDue = (n: number, sessions = 0) => emptyProgress({ assessments: baselineDone(), sessions: done(sessions), cards: course.entries.slice(0, n).map((e) => ({ ...learnedCard(e, "ear", "2026-12-01"), dueDay: D })) });
const begin = (due = 0, sessions = 0) => startSession(withDue(due, sessions), course, D, now).active;
const run = (a: ActiveSession, ...events: SessionEvent[]) => events.reduce((s, e) => reduce(s, e, course), a);
const min = (m: number): SessionEvent => ({ e: "tick", ms: m * MIN });
const at = (a: ActiveSession) => currentStep(a, course);
const card = (a: ActiveSession) => (at(a) as Extract<Step, { k: "card" }>).cardId;
const total = (a: ActiveSession) => TOTAL_MS - totalRemaining(a);
/** Through reviews and new prompts, in no time. */
const toDialogue = (sessions = 0) => {
  let a = run(begin(0, sessions), { e: "fillDone" });
  if (a.fill === "replay") a = run(a, { e: "fillDone" });
  while (a.block === "new") a = run(a, { e: "graded", cardId: card(a), grade: "good" });
  return a;
};
const steps = (a: ActiveSession): ActiveSession => {
  while (at(a).k === "dialogue") {
    const s = (at(a) as Extract<Step, { k: "dialogue" }>).step;
    if (s === "questions") for (let i = 0; i < 3; i += 1) a = run(a, { e: "answer", index: i, choice: 0 });
    if (s === "gaps") for (let i = 0; i < 5; i += 1) a = run(a, { e: "gap", index: i, choice: 0 });
    a = run(a, { e: "dialogueStep", from: s });
  }
  return a;
};

describe("reviews and new prompts", () => {
  it("walks the due cards, then a second ear task, then an earlier dialogue, then new prompts", () => {
    let a = begin(2, 2); // Session 3: shadowing day, dialogue 1 is finished.
    expect(at(a)).toMatchObject({ k: "card", phase: "review", index: 0, total: 2 });
    a = run(a, { e: "graded", cardId: card(a), grade: "good" });
    a = run(a, { e: "graded", cardId: card(a), grade: "again" });
    expect(a.misses).toHaveLength(1);
    expect(at(a)).toEqual({ k: "practice", phase: "ear2", kind: "pairs", dialogueId: "d1" });
    a = run(a, { e: "fillDone" });
    expect(at(a)).toEqual({ k: "replay", dialogueId: "d1" });
    a = run(a, { e: "fillDone" });
    expect(at(a)).toMatchObject({ k: "card", phase: "new", index: 0, total: 3 });
  });
  it("skips the replay when there is no earlier dialogue", () => {
    expect(run(begin(), { e: "fillDone" }).block).toBe("new");
  });
  it("ends the fill at exactly nine minutes", () => {
    const a = run(begin(), min(8.99));
    expect(a.block).toBe("reviews");
    expect(blockRemaining(a)).toBeCloseTo(600);
    const b = run(a, min(1));
    expect([b.block, b.ms.reviews]).toEqual(["new", 9 * MIN]);
    expect(b.ms.new).toBeCloseTo(0.99 * MIN);
  });
  it("gives an open card up to a minute after nine minutes and opens no other card", () => {
    let a = run(begin(20), min(8.5));
    const open = card(a);
    a = run(a, min(1));
    expect([a.block, card(a), blockRemaining(a)]).toEqual(["reviews", open, 0]);
    expect(run(a, { e: "graded", cardId: open, grade: "good" })).toMatchObject({ block: "new", reviewPos: 1 });
    const late = run(a, min(0.5));
    expect([late.block, late.ms.reviews, late.reviewPos, late.misses.length]).toEqual(["new", 10 * MIN, 0, 0]);
  });
  it("stops new prompts at three minutes with the same grace", () => {
    const a = run(begin(), { e: "fillDone" }, min(2.9)), first = card(a);
    expect(run(a, { e: "graded", cardId: first, grade: "good" }).block).toBe("new");
    expect(run(a, min(0.2), { e: "graded", cardId: first, grade: "good" }).block).toBe("dialogue");
    const late = run(a, min(1.1));
    expect([late.block, late.freshPos, late.ms.new]).toEqual(["dialogue", 0, 4 * MIN]);
  });
  it("records a grade without moving on, then moves on once", () => {
    const a = begin(3), id = card(a);
    const held = run(a, { e: "graded", cardId: id, grade: "again", advance: false });
    expect(at(held)).toMatchObject({ cardId: id, index: 0, graded: true });
    expect(run(held, { e: "graded", cardId: id, grade: "good" })).toBe(held);
    const next = run(held, { e: "next", cardId: id });
    expect([next.reviewPos, next.pending, next.misses]).toEqual([1, null, [id]]);
    expect(run(next, { e: "next", cardId: id })).toBe(next);
    // The minute runs out while the answer is on screen: the card still counts.
    expect(run(held, min(10.5))).toMatchObject({ block: "new", reviewPos: 1, pending: null });
  });
  it("ignores double taps and events that do not belong to the screen", () => {
    const a = begin(3), id = card(a), b = run(a, { e: "graded", cardId: id, grade: "good" });
    for (const e of [{ e: "graded", cardId: id, grade: "good" }, { e: "next", cardId: id }, { e: "fillDone" }, { e: "practiceDone" }, { e: "finish" }, { e: "leaveDialogue" }, { e: "dialogueStep" }, { e: "answer", index: 0, choice: 0 }, { e: "tick", ms: -5 }, { e: "tick", ms: NaN }, { e: "cardGone", cardId: "nope" }] as SessionEvent[]) expect(run(b, e)).toBe(b);
    expect(a.reviewPos).toBe(0); // The input object is never changed.
  });
  it("removes a suspended card from every queue", () => {
    let a = begin(3);
    const [one, two, three] = a.reviews as [string, string, string];
    a = run(a, { e: "graded", cardId: one, grade: "again" }, { e: "cardGone", cardId: two });
    expect([a.reviews, card(a)]).toEqual([[one, three], three]);
    a = run(a, { e: "cardGone", cardId: one });
    expect([a.reviews, a.reviewPos, a.misses]).toEqual([[three], 0, []]);
    expect(at(run(a, { e: "cardGone", cardId: three })).k).toBe("practice");
  });
});

describe("dialogue", () => {
  it("runs the exact step order", () => {
    const order = (sessions: number) => { let a = toDialogue(sessions); const seen: string[] = []; for (let s = at(a); s.k === "dialogue"; s = at(a)) { seen.push(s.step); a = run(a, ...[0, 1, 2, 3, 4].flatMap((i): SessionEvent[] => [{ e: "answer", index: i, choice: 1 }, { e: "gap", index: i, choice: 1 }]), { e: "dialogueStep" }); } return seen; };
    expect(order(0)).toEqual(STEPS_A);
    expect(order(1)).toEqual(STEPS_B);
  });
  it("does not leave the questions unanswered, keeps first answers and counts them", () => {
    let a = run(toDialogue(), { e: "dialogueStep" }, { e: "dialogueStep", from: "listen1" });
    expect(at(a)).toMatchObject({ step: "listen2" }); // The second tap came from the screen before.
    a = run(a, { e: "dialogueStep" });
    expect(run(a, { e: "dialogueStep" })).toBe(a);
    a = run(a, { e: "answer", index: 0, choice: 0 }, { e: "answer", index: 0, choice: 2 }, { e: "answer", index: 1, choice: 0 }, { e: "answer", index: 2, choice: 2 }, { e: "answer", index: 3, choice: 0 });
    expect([a.answers, a.score]).toEqual([[0, 0, 2], { correct: 2, total: 3 }]);
  });
  it("protects ten minutes", () => {
    let a = steps(run(toDialogue(), min(4)));
    expect(at(a)).toEqual({ k: "stay", dialogueId: "d1", day: "A", remainingMs: 6 * MIN });
    expect(run(a, { e: "leaveDialogue" })).toBe(a);
    a = run(a, min(6));
    expect(at(a)).toMatchObject({ k: "stay", remainingMs: 0 });
    expect(run(a, { e: "leaveDialogue" }).block).toBe("practice");
    expect(run(a, min(1))).toMatchObject({ block: "practice", ms: { dialogue: 11 * MIN } });
  });
  it("goes straight to practice when the steps end after ten minutes, with the time that is left", () => {
    const a = steps(run(begin(), min(9), min(4), min(12)));
    expect(a).toMatchObject({ block: "practice", dialogueDone: true });
    expect(blockRemaining(a)).toBe(3 * MIN);
    expect(run(a, min(3)).block).toBe("finish");
  });
  it("stops an unfinished dialogue at 28 minutes and brings the same day back", () => {
    let a = run(toDialogue(), { e: "dialogueStep" }, min(40));
    expect(a).toMatchObject({ ended: "incomplete", dialogueDone: false, ms: { dialogue: 28 * MIN, practice: 0, finish: 2 * MIN } });
    a = run(toDialogue(), { e: "dialogueStep" }, min(28));
    expect(at(a)).toMatchObject({ k: "summary" });
    const s = closeSession(run(a, { e: "finish" }), now);
    expect(s).toMatchObject({ completed: false, dialogueCompleted: false });
    expect(nextDialogue(emptyProgress({ sessions: [s] }), course)).toMatchObject({ dialogueId: "d1", day: "A" });
  });
});

describe("finish and limits", () => {
  it("asks today's misses once, without a second grade, then shows the summary", () => {
    let a = run(begin(2), { e: "tick", ms: 1000 });
    const ids = [...a.reviews];
    for (const id of ids) a = run(a, { e: "graded", cardId: id, grade: "again" });
    a = run(a, { e: "fillDone" });
    while (a.block === "new") a = run(a, { e: "graded", cardId: card(a), grade: "good" });
    a = run(steps(a), min(10), { e: "leaveDialogue" }, { e: "practicePos", pos: 3 }, { e: "practiceDone" });
    expect(at(a)).toEqual({ k: "card", phase: "reask", cardId: ids[0], index: 0, total: 2 });
    expect(run(a, { e: "graded", cardId: ids[0]!, grade: "good" })).toBe(a);
    a = run(a, { e: "reasked", cardId: ids[0]! }, { e: "reasked", cardId: ids[0]! }, { e: "reasked", cardId: ids[1]! });
    expect(at(a)).toEqual({ k: "summary" });
    a = run(a, { e: "finish" });
    expect(a.ended).toBe("complete");
    expect(run(a, min(1))).toBe(a);
    expect(closeSession(a, now)).toMatchObject({ id: `s-${D}`, n: 1, completed: true, dialogueCompleted: true, newIntroduced: 3, questions: { total: 3 } });
  });
  it("closes at thirty minutes whatever is showing, however long the tick", () => {
    const a = run(begin(5), min(500));
    expect([total(a), a.ended]).toEqual([TOTAL_MS, "incomplete"]);
    expect(a.ms).toEqual({ reviews: 10 * MIN, new: 4 * MIN, dialogue: 14 * MIN, practice: 0, finish: 2 * MIN });
    const b = run(steps(toDialogue()), min(500));
    expect([total(b), b.ended, b.ms.practice]).toEqual([TOTAL_MS, "complete", 6 * MIN]);
  });
  it("counts a session as completed once the finish block is reached, even if the app is closed there", () => {
    const a = run(steps(toDialogue()), min(10), { e: "leaveDialogue" });
    expect(closeSession(a, now).completed).toBe(false);
    expect(closeSession(run(a, { e: "practiceDone" }), now).completed).toBe(true);
  });
  it("survives being saved and loaded at every step", () => {
    const learner: Learner = { seconds: () => 9, grade: (c) => (c.type === "ear" ? "again" : "good") };
    const seen = playSession(withDue(6, 2), course, D, now, learner).steps;
    let kept = begin(4, 2), loaded = kept;
    for (let i = 0; i < 80 && !kept.ended; i += 1) {
      const s = at(kept);
      const e: SessionEvent[] = s.k === "card" && i % 3 === 0 ? [{ e: "graded", cardId: s.cardId, grade: "again" }] : s.k === "dialogue" ? [{ e: "gap", index: i % 5, choice: 0 }, { e: "answer", index: i % 3, choice: 0 }, { e: "dialogueStep" }] : [];
      kept = run(kept, min(0.4), ...e);
      loaded = run(JSON.parse(JSON.stringify(loaded)) as ActiveSession, min(0.4), ...e);
      expect(loaded).toEqual(kept);
    }
    expect(kept.ended).not.toBeNull();
    expect(new Set(seen.map((s) => s.k))).toEqual(new Set(["card", "practice", "replay", "dialogue", "stay", "summary"]));
  });
});

describe("what a day B keeps and shadows", () => {
  const toEnd = (sessions: number) => run(steps(toDialogue(sessions)), min(10), { e: "leaveDialogue" });
  it("counts the right gaps in the finished record, also those answered before an update", () => {
    const a = toEnd(1), closed = closeSession(a, now);
    expect(closed.gaps).toEqual({ correct: 2, total: 5 }); // every choice was 0, and the answers are 0, 1, 2, 0, 1
    expect(closeSession(toEnd(0), now)).not.toHaveProperty("gaps");
    let old = run(toDialogue(1), { e: "dialogueStep", from: "listen1" }, { e: "gap", index: 0, choice: 0 });
    const { gapScore: _new, ...before } = old;
    old = run(before, { e: "gap", index: 1, choice: 0 });
    expect(old.gapScore).toEqual({ correct: 1, total: 2 });
  });
  it("shadows an earlier dialogue after a day B that ended with shadowing", () => {
    const shadowed = Array.from({ length: 24 }, (_, i) => i).filter((i) => i % 3 === 2).map((i) => { const a = toEnd(i), s = at(a) as Extract<Step, { k: "practice" }>; return { kind: s.kind, same: s.dialogueId === a.dialogueId, day: a.dialogueDay }; });
    expect(shadowed.every((x) => x.kind === "shadowing" && x.same === (x.day === "A"))).toBe(true);
    expect(shadowed.some((x) => x.day === "B")).toBe(true);
  });
  it("takes another task when there is no earlier dialogue", () => {
    const p = emptyProgress({ assessments: baselineDone(), sessions: done(5).map((s) => ({ ...s, dialogueId: "d3" })) });
    const { active } = startSession(p, course, D, now);
    expect([active.dialogueId, active.dialogueDay, active.practice, active.ear2]).toEqual(["d3", "B", "dictation", "pairs"]);
  });
});

describe("across sessions", () => {
  it("rotates practice, never repeats it as the second ear task, and advances dialogues by completed session", () => {
    const plan = Array.from({ length: 16 }, (_, i) => begin(0, i));
    expect(plan.slice(0, 6).map((a) => a.practice)).toEqual(["pairs", "dictation", "shadowing", "pairs", "dictation", "shadowing"]);
    expect(plan.every((a) => a.ear2 !== a.practice && a.ear2 !== "shadowing")).toBe(true);
    expect(plan.map((a) => a.dialogueId + a.dialogueDay)).toEqual(["d1A", "d1B", "d2A", "d2B", "d3A", "d3B", "d4A", "d4B", "d5A", "d5B", "d6A", "d6B", "d7A", "d7B", "d1A", "d1B"]);
    expect(plan.every((a) => a.replayId !== a.dialogueId)).toBe(true);
    expect(nextDialogue(emptyProgress({ sessions: done(14) }), course).review).toBe(true);
    expect(Array.from({ length: 60 }, (_, i) => nextDialogue(emptyProgress({ sessions: done(i) }), course).dialogueId)).not.toContain("ta");
  });
  it("keeps the number, practice and dialogue after an unfinished session, and refuses a second session on one day", () => {
    const p = emptyProgress({ sessions: [...done(1), session("2026-12-31", { n: 2, completed: false })] });
    expect(startSession(p, course, D, now).active).toMatchObject({ n: 2, practice: "dictation", dialogueId: "d1", dialogueDay: "B" });
    expect(() => startSession(emptyProgress({ sessions: [session(D)] }), course, D, now)).toThrow();
  });
  it("never dictates a sentence that contains one of today's new words", () => {
    const p = withDue(2), a = startSession(p, course, D, now).active, fresh = a.fresh[0]!.split(":")[0]!;
    const used = dictationPool(a, p, course, "ear2")[0]!;
    const with_ = { ...course, entries: course.entries.map((e) => (e.example === used ? { ...e, example: { ...used, tokens: [...used.tokens, { segs: [], word: fresh }] } } : e)) };
    expect(dictationPool(a, p, with_, "ear2").map((s) => s.audio)).not.toContain(used.audio);
  });
  it("never uses today's unheard dialogue for early dictation", () => {
    const p = withDue(2), a = startSession(p, course, D, now).active;
    const today = new Set(course.dialogues[0]!.lines.map((l) => l.audio));
    const pool = dictationPool(a, p, course, "ear2");
    expect(pool).toHaveLength(8);
    expect(pool.some((s) => today.has(s.audio))).toBe(false);
    expect(pool.map((s) => s.audio)).toEqual(dictationPool(a, p, course, "ear2").map((s) => s.audio));
    for (const c of a.fresh) expect(pool.map((s) => s.audio)).not.toContain(`example/${c.split(":")[0]}`);
    expect(dictationPool(a, p, course, "practice")).toBe(course.dialogues[0]!.lines);
  });
});
