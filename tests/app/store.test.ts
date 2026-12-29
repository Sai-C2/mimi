import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createAppStore, type AppStore, type Deps } from "../../src/app/store.ts";
import type { App } from "../../src/app/contract.ts";
import { makeBackup, readBackup } from "../../src/platform/backup.ts";
import { openStore, StoreError, type Store } from "../../src/platform/db.ts";
import { addDays } from "../../src/lib/days.ts";
import type { Assessment, Course, Progress, Step } from "../../src/types.ts";
import { fixtureCourse } from "./fixture.ts";

const info = { ms: 4000, replays: 0 };
let clock = new Date(2027, 0, 11, 20, 0, 0);
const at = (day: number, h: number, m = 0) => { clock = new Date(2027, 0, 10 + day, h, m, 0); };
const wait = (ms: number) => { clock = new Date(clock.getTime() + ms); };
let n = 0;
const open: AppStore[] = [];
afterEach(() => { for (const s of open.splice(0)) s.dispose(); vi.restoreAllMocks(); });

type Rig = { store: AppStore; db: Store; app: App; problem: string | null; disk(): Promise<Progress> };
/** Opens the app the way main.tsx does, on a named database so a second call is a reload. */
async function launch(name: string, over: Partial<Deps> = {}, course: Course = fixtureCourse()): Promise<Rig> {
  const db = await openStore(name);
  const store = createAppStore({
    openStore: async () => db, loadCourse: async () => course, now: () => clock, requestPersist: async () => true,
    startOffline: () => ({ retry() {} }), makeBackup, readBackup, shareBackup: async () => ({ ok: true, message: "Saved" }), ...over,
  });
  open.push(store);
  await store.start(); await store.idle();
  const ready = () => { const v = store.view(); if (v.k !== "ready") throw new Error(`not ready: ${JSON.stringify(v)}`); return v; };
  return { store, db, get app() { return ready().app; }, get problem() { return ready().problem; }, disk: () => db.load() };
}
const DONE_BASELINE = (day: string): Assessment[] => (["base-paper", "base-audio", "base-pairs", "base-dialogue"] as const).map((id) => ({ id, startedAt: clock.toISOString(), finishedAt: clock.toISOString(), day, order: [], results: {} }));
async function fresh(over: Partial<Deps> = {}) {
  const name = `t${n++}`;
  const db = await openStore(name);
  await db.commit({ put: { assessments: DONE_BASELINE("2027-01-10") } });
  return { name, rig: await launch(name, over) };
}
const reload = async (name: string, from: Rig, over: Partial<Deps> = {}, course?: Course) => { await from.store.idle(); from.store.dispose(); return launch(name, over, course); };

type CardStep = Extract<Step, { k: "card" }>;
const cardStep = (r: Rig): CardStep => { const s = r.app.step; if (s?.k !== "card") throw new Error(`expected a card, got ${JSON.stringify(s)}`); return s; };
const block = (r: Rig) => r.app.progress.active?.block;
async function toBlock(r: Rig, want: string, limit = 400) {
  for (let i = 0; i < limit && r.app.progress.active && block(r) !== want; i++) await forward(r);
  expect(block(r)).toBe(want);
}
/** One learner action, whatever is on screen. */
async function forward(r: Rig) {
  const s = r.app.step!, a = r.app.actions;
  if (s.k === "card") await (s.phase === "reask" ? a.event({ e: "reasked", cardId: s.cardId }) : a.grade(s.cardId, "good", info));
  else if (s.k === "practice") await a.event(s.phase === "ear2" ? { e: "fillDone" } : { e: "practiceDone" });
  else if (s.k === "replay") await a.event({ e: "fillDone" });
  else if (s.k === "dialogue") {
    const d = r.app.course.dialogues.find((x) => x.id === s.dialogueId)!;
    if (s.step === "questions") for (const [index, q] of d.questions.entries()) await a.event({ e: "answer", index, choice: q.answer });
    if (s.step === "gaps") for (const [index, g] of d.gaps.entries()) await a.event({ e: "gap", index, choice: g.answer });
    await a.event({ e: "dialogueStep", from: s.step });
  } else if (s.k === "stay") { wait(60_000); await (s.remainingMs > 0 ? a.event({ e: "tick", ms: 60_000 }) : a.event({ e: "leaveDialogue" })); }
  else await a.event({ e: "finish" });
}
async function finish(r: Rig) { for (let i = 0; i < 400 && r.app.progress.active; i++) await forward(r); }

describe("vertical slice with 予約", () => {
  it("starts, records one review, persists, reloads and resumes", async () => {
    at(1, 20); const { name, rig } = await fresh();
    expect(rig.app.today.k).toBe("ready");
    await rig.app.actions.startSession();
    expect(rig.app.route).toBe("session");
    await toBlock(rig, "new");
    const first = cardStep(rig), card = rig.app.progress.cards.find((c) => c.id === first.cardId)!;
    expect(card.type).toBe("ear");
    expect(rig.app.course.entries.find((e) => e.id === card.entryId)!.written).toBe("予約");
    await rig.app.actions.grade(first.cardId, "again", { ms: 5200, replays: 1 }, false);
    expect(cardStep(rig).cardId).toBe(first.cardId);
    const again = await reload(name, rig);
    expect(again.app.today.k).toBe("resume");
    expect(again.app.progress.reviews).toHaveLength(1);
    expect(again.app.progress.reviews[0]).toMatchObject({ cardId: first.cardId, grade: "again", ms: 5200, replays: 1, first: true, gap: null });
    await again.app.actions.startSession();
    // Closed while the answer was being read: it comes back as already graded and cannot be graded again.
    expect(cardStep(again)).toMatchObject({ cardId: first.cardId, graded: true });
    await again.app.actions.grade(first.cardId, "good", info);
    expect(again.app.progress.reviews).toHaveLength(1);
    await again.app.actions.next(first.cardId);
    expect(cardStep(again).cardId).not.toBe(first.cardId);
    expect(again.app.progress.active!.misses).toContain(first.cardId);
    expect(again.app.progress.cards.find((c) => c.id === first.cardId)!.dueDay).toBe(addDays(again.app.day, 1));
  });

  it("follows the worked example: eye unlocks after a later pass and stores the typed answer", async () => {
    at(1, 20); let { name, rig } = await fresh();
    const play = async (type: string, grade: "again" | "good", typed?: string) => {
      await rig.app.actions.startSession();
      for (let i = 0; i < 60; i++) {
        const s = rig.app.step;
        if (s?.k === "card" && s.phase !== "reask") {
          const c = rig.app.progress.cards.find((x) => x.id === s.cardId)!;
          if (c.entryId === "w000") { expect(c.type).toBe(type); await rig.app.actions.grade(c.id, grade, { ...info, ...(typed ? { typed } : {}) }); break; }
        }
        await forward(rig);
      }
      await finish(rig);
    };
    await play("ear", "again");
    at(2, 21); rig = await reload(name, rig); await play("ear", "good");
    const eye = rig.app.progress.cards.find((c) => c.entryId === "w000" && c.type === "eye")!;
    expect(eye.unlockDay).toBe("2027-01-13");
    at(3, 7); rig = await reload(name, rig); await play("eye", "again", "よやっく");
    expect(rig.app.progress.reviews.at(-1)).toBeDefined();
    expect(rig.app.progress.reviews.find((r) => r.cardId === eye.id)!.typed).toBe("よやっく");
    at(4, 21); rig = await reload(name, rig); await play("eye", "good", "よやく");
    expect(rig.app.progress.cards.some((c) => c.entryId === "w000" && c.type === "say")).toBe(true);
  });
});

describe("one tap, one review", () => {
  it("ignores a second tap and a stale tap, in memory and on disk", async () => {
    at(1, 20); const { rig } = await fresh();
    await rig.app.actions.startSession(); await toBlock(rig, "new");
    const { cardId } = cardStep(rig), { grade } = rig.app.actions;
    await Promise.all([grade(cardId, "good", info), grade(cardId, "again", info), grade(cardId, "good", info)]);
    await grade(cardId, "again", info);
    const d = await rig.disk();
    expect(d.reviews).toHaveLength(1);
    expect(d.reviews[0].grade).toBe("good");
    expect(d.cards.find((c) => c.id === cardId)!.fsrs!.reps).toBe(1);
    expect(d.active!.freshPos).toBe(1);
  });
  it("ignores a second grade while the answer stays on screen, and next() moves on once", async () => {
    at(1, 20); const { rig } = await fresh();
    await rig.app.actions.startSession(); await toBlock(rig, "new");
    const { cardId } = cardStep(rig), a = rig.app.actions;
    await a.grade(cardId, "again", info, false); await a.grade(cardId, "good", info, false); await a.grade(cardId, "good", info);
    expect(cardStep(rig).cardId).toBe(cardId);
    await Promise.all([a.next(cardId), a.next(cardId)]);
    expect(rig.app.progress.active!.freshPos).toBe(1);
    expect((await rig.disk()).reviews.map((r) => r.grade)).toEqual(["again"]);
  });
  it("starts one session however often Start is pressed", async () => {
    at(1, 20); const { rig } = await fresh();
    await Promise.all([rig.app.actions.startSession(), rig.app.actions.startSession()]);
    const id = rig.app.progress.active!.id;
    await finish(rig); await rig.app.actions.startSession();
    expect(rig.app.progress.active).toBeNull();
    expect((await rig.disk()).sessions.map((s) => s.id)).toEqual([id]);
  });
});

describe("reload in each block", () => {
  for (const want of ["reviews", "new", "dialogue", "practice", "finish"] as const) {
    it(`resumes in ${want}`, async () => {
      at(1, 20); let { name, rig } = await fresh();
      await rig.app.actions.startSession(); await finish(rig);
      at(2, 20); rig = await reload(name, rig);
      await rig.app.actions.startSession(); await toBlock(rig, want);
      const before = rig.app.progress.active!, step = rig.app.step;
      expect(step).not.toBeNull();
      const again = await reload(name, rig);
      expect(again.app.progress.active).toEqual(before);
      expect(again.app.today.k).toBe("resume");
      await again.app.actions.startSession();
      expect(again.app.step).toEqual(step);
      await finish(again);
      expect(again.app.progress.sessions.at(-1)).toMatchObject({ completed: true, dialogueCompleted: true, n: 2 });
      expect(again.app.today.k).toBe("done");
    });
  }
});

describe("time", () => {
  it("writes ticks at most every five seconds, and when the page is hidden", async () => {
    at(1, 20); const { rig } = await fresh();
    await rig.app.actions.startSession(); await toBlock(rig, "dialogue");
    const spy = vi.spyOn(rig.db, "commit"), start = rig.app.progress.active!.ms.dialogue;
    for (let i = 0; i < 4; i++) { wait(1000); await rig.app.actions.event({ e: "tick", ms: 1000 }); }
    expect(spy).toHaveBeenCalledTimes(0);
    expect(rig.app.progress.active!.ms.dialogue).toBe(start + 4000);
    await rig.store.hidden();
    expect((await rig.disk()).active!.ms.dialogue).toBe(start + 4000);
    for (let i = 0; i < 6; i++) { wait(1000); await rig.app.actions.event({ e: "tick", ms: 1000 }); }
    expect(spy).toHaveBeenCalledTimes(2);
  });
  it("closes a session as partial after 4 a.m. and keeps its grades", async () => {
    at(1, 23, 50); const { rig } = await fresh();
    await rig.app.actions.startSession(); await toBlock(rig, "new");
    const { cardId } = cardStep(rig); await rig.app.actions.grade(cardId, "good", info);
    at(2, 3, 59); await rig.store.shown();
    expect(rig.app.route).toBe("session"); expect(rig.app.day).toBe("2027-01-11");
    at(2, 4, 1); await rig.store.shown();
    expect(rig.app.progress.active).toBeNull(); expect(rig.app.route).toBe("today"); expect(rig.app.day).toBe("2027-01-12");
    const d = await rig.disk();
    expect(d.reviews).toHaveLength(1); expect(d.active).toBeNull();
    expect(d.sessions).toHaveLength(1); expect(d.sessions[0]).toMatchObject({ date: "2027-01-11", completed: false, dialogueCompleted: false });
    expect(rig.app.today).toMatchObject({ k: "ready", lastWasPartial: true });
  });
  it("closes yesterday's session on launch too", async () => {
    at(1, 20); let { name, rig } = await fresh();
    await rig.app.actions.startSession(); await toBlock(rig, "dialogue");
    at(2, 20); rig = await reload(name, rig);
    expect(rig.app.progress.active).toBeNull();
    expect(rig.app.progress.sessions[0].completed).toBe(false);
    expect(rig.app.today).toMatchObject({ k: "ready", dialogueDay: "A", dialogueNumber: 1 });
  });
  it("lets a session in the foreground finish under the day it started", async () => {
    at(2, 3, 50); const { rig } = await fresh();
    await rig.app.actions.startSession(); await toBlock(rig, "new");
    at(2, 4, 5); await rig.app.actions.grade(cardStep(rig).cardId, "good", info);
    expect(rig.app.progress.reviews[0].day).toBe("2027-01-11");
  });
  it("keeps a graded answer when the block runs out while it is being read", async () => {
    at(1, 20); const { rig } = await fresh();
    await rig.app.actions.startSession(); await toBlock(rig, "new");
    const { cardId } = cardStep(rig);
    await rig.app.actions.grade(cardId, "again", info, false);
    for (let i = 0; i < 300 && block(rig) === "new"; i++) { wait(1000); await rig.app.actions.event({ e: "tick", ms: 1000 }); }
    expect(block(rig)).toBe("dialogue");
    expect(rig.app.progress.active!.misses).toContain(cardId);
  });
});

describe("reports and content", () => {
  it("suspends a reported card, moves on, and brings it back when resolved", async () => {
    at(1, 20); let { name, rig } = await fresh();
    await rig.app.actions.startSession(); await toBlock(rig, "new");
    const { cardId } = cardStep(rig);
    await rig.app.actions.report("w000", "予約", "The audio says something else", cardId);
    expect(cardStep(rig).cardId).not.toBe(cardId);
    rig = await reload(name, rig);
    const issue = rig.app.progress.issues[0];
    expect(issue).toMatchObject({ cardId, resolved: false, note: "The audio says something else" });
    expect(rig.app.progress.cards.find((c) => c.id === cardId)!.suspended).toBe(true);
    await rig.app.actions.resolveIssue(issue.id);
    expect((await rig.disk()).cards.find((c) => c.id === cardId)!.suspended).toBe(false);
  });
  it("suspends removed entries without deleting them, and restores them if they return", async () => {
    at(1, 20); let { name, rig } = await fresh();
    await rig.app.actions.startSession(); await toBlock(rig, "new");
    const { cardId } = cardStep(rig); await rig.app.actions.grade(cardId, "good", info);
    const next = fixtureCourse("fixture-2"); next.entries = next.entries.filter((e) => e.id !== "w000");
    rig = await reload(name, rig, {}, next);
    expect(rig.app.progress.settings.contentVersion).toBe("fixture-2");
    expect(rig.app.progress.cards.find((c) => c.id === cardId)).toMatchObject({ suspended: true });
    expect(rig.app.progress.reviews).toHaveLength(1);
    rig = await reload(name, rig, {}, fixtureCourse("fixture-3"));
    expect(rig.app.progress.cards.find((c) => c.id === cardId)!.suspended).toBe(false);
  });
});

describe("storage failures", () => {
  it("keeps the screen, changes nothing and says so in plain words", async () => {
    at(1, 20); const { rig } = await fresh();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await rig.app.actions.startSession(); await toBlock(rig, "new");
    const before = rig.app.progress, { cardId } = cardStep(rig);
    const spy = vi.spyOn(rig.db, "commit").mockRejectedValueOnce(new DOMException("full", "QuotaExceededError"));
    expect(await rig.app.actions.grade(cardId, "good", info)).toBe(false);
    expect(rig.problem).toMatch(/could not be saved/i);
    expect(rig.app.route).toBe("session"); expect(rig.app.progress).toBe(before);
    expect((await rig.disk()).reviews).toHaveLength(0);
    expect(await rig.app.actions.grade(cardId, "good", info)).toBe(true);
    expect(rig.problem).toBeNull(); expect(rig.app.progress.reviews).toHaveLength(1);
    expect(spy).toHaveBeenCalledTimes(2);
  });
  it("does not write twice when a write went through but storage never answered", async () => {
    at(1, 20); const { rig } = await fresh();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await rig.app.actions.startSession(); await toBlock(rig, "new");
    const { cardId } = cardStep(rig), real = rig.db.commit;
    const spy = vi.spyOn(rig.db, "commit").mockImplementationOnce(async (c) => { await real(c); throw new StoreError("stuck", "Storage did not answer. Try again."); });
    expect(await rig.app.actions.grade(cardId, "again", { ...info, typed: "よやっく" }, false)).toBe(false);
    expect(rig.problem).toBe("Storage did not answer. Try again.");
    wait(9000);
    // Another answer gets no verdict, because the first one is what counts. The same one is simply there.
    expect(await rig.app.actions.grade(cardId, "good", info, false)).toBe(false);
    expect([rig.app.route, rig.problem]).toEqual(["today", "Your first answer was saved after all, so that one counts. Open it again to go on."]);
    expect(await rig.app.actions.grade(cardId, "again", info, false)).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
    const d = await rig.disk();
    expect(d.reviews.map((r) => [r.grade, r.typed])).toEqual([["again", "よやっく"]]);
    expect(rig.app.progress.reviews).toEqual(d.reviews); expect(cardStep(rig)).toMatchObject({ cardId, graded: true });
    await rig.app.actions.next(cardId);
    expect(cardStep(rig).cardId).not.toBe(cardId);
  });
  it("keeps counting time without storage, does not ask it every second, and loses no time once it is back", async () => {
    at(1, 20); const { rig } = await fresh();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await rig.app.actions.startSession(); await toBlock(rig, "dialogue");
    const start = rig.app.progress.active!.ms.dialogue, tick = async () => { wait(1000); await rig.app.actions.event({ e: "tick", ms: 1000 }); };
    const write = vi.spyOn(rig.db, "commit").mockRejectedValue(new StoreError("stuck", "No answer.")), read = vi.spyOn(rig.db, "load").mockRejectedValue(new StoreError("stuck", "No answer."));
    for (let i = 0; i < 25; i++) await tick();
    expect(write).toHaveBeenCalledTimes(1); expect(read.mock.calls.length).toBeLessThanOrEqual(2);
    expect(rig.app.progress.active!.ms.dialogue).toBe(start + 24_000); // the tick whose write failed was not counted
    expect(rig.problem).toBe("No answer.");
    write.mockRestore(); read.mockRestore();
    await rig.app.actions.event({ e: "dialogueStep", from: "listen1" });
    expect(rig.problem).toBeNull();
    expect((await rig.disk()).active).toMatchObject({ dialogueStep: 1, ms: { dialogue: start + 24_000 } });
  });
  it("says whether an assessment and a report were stored, and keeps the previous record if not", async () => {
    at(0, 20); const rig = await launch(`t${n++}`);
    vi.spyOn(console, "error").mockImplementation(() => {});
    await rig.app.actions.startAssessment("base-pairs");
    const a = rig.app.progress.assessments[0], one = { ...a, results: { [a.order[0]]: true } };
    const spy = vi.spyOn(rig.db, "commit").mockRejectedValueOnce(new DOMException("full", "QuotaExceededError"));
    expect(await rig.app.actions.saveAssessment(one)).toBe(false);
    expect(rig.app.progress.assessments[0].results).toEqual({});
    expect(await rig.app.actions.saveAssessment(one)).toBe(true);
    spy.mockRejectedValueOnce(new DOMException("full", "QuotaExceededError"));
    expect(await rig.app.actions.report("pair/long-1", "x", "")).toBe(false);
    expect(await rig.app.actions.report("pair/long-1", "x", "")).toBe(true);
    expect((await rig.disk()).issues.map((i) => [i.ref, i.cardId])).toEqual([["pair/long-1", undefined]]);
  });
  it("keeps a typed word without counting it as answered", async () => {
    at(0, 20); const name = `t${n++}`, rig = await launch(name);
    await rig.app.actions.startAssessment("base-audio");
    const a = rig.app.progress.assessments[0], word = a.order[0];
    expect(await rig.app.actions.saveAssessment({ ...a, typed: { [word]: "うみ" } })).toBe(true);
    const again = await reload(name, rig), b = again.app.progress.assessments[0];
    expect([b.typed, b.results, b.finishedAt]).toEqual([{ [word]: "うみ" }, {}, null]);
    expect(again.app.today).toMatchObject({ next: "base-audio", resume: true });
    const file = await readBackup(JSON.stringify(await makeBackup(again.app.progress, "x", clock.toISOString())));
    expect(file.ok && file.backup.assessments).toEqual([b]);
  });
  it("stores a practice trial with its place, once per planned attempt, or neither", async () => {
    at(1, 20); const { name, rig } = await fresh();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await rig.app.actions.startSession();
    for (let i = 0; i < 400 && !(rig.app.step?.k === "practice" && rig.app.step.kind === "pairs"); i++) await forward(rig);
    const t = { id: `${rig.app.progress.active!.id}/practice/0`, contrast: "long", pairId: "long-1", voice: "f1", side: "a", correct: true, heldOut: false, ms: 900, task: "practice" } as const;
    vi.spyOn(rig.db, "commit").mockRejectedValueOnce(new DOMException("full", "QuotaExceededError"));
    expect(await rig.app.actions.trial(t, 1)).toBe(false);
    let d = await rig.disk(); expect([d.trials.length, d.active!.practicePos]).toEqual([0, 0]);
    expect(await rig.app.actions.trial(t, 1)).toBe(true);
    // Closed before Next: the next question comes, and the first one cannot be stored again.
    const again = await reload(name, rig);
    expect(again.app.progress.active!.practicePos).toBe(1);
    expect(await again.app.actions.trial({ ...t, correct: false }, 1)).toBe(true);
    d = await again.disk(); expect(d.trials.map((x) => [x.id, x.correct])).toEqual([[t.id, true]]);
  });
  it("stores a pair test's answer and its trial together, or neither", async () => {
    at(0, 20); const rig = await launch(`t${n++}`);
    vi.spyOn(console, "error").mockImplementation(() => {});
    await rig.app.actions.startAssessment("base-pairs");
    const a = rig.app.progress.assessments[0], key = a.order[0], one = { ...a, results: { [key]: true } };
    const t = { id: `base-pairs/${key}`, contrast: "long", pairId: "long-1", voice: "held", side: "a", correct: true, heldOut: true, ms: 900, task: "base-pairs" } as const;
    const spy = vi.spyOn(rig.db, "commit").mockRejectedValueOnce(new DOMException("full", "QuotaExceededError"));
    expect(await rig.app.actions.saveAssessment(one, t)).toBe(false);
    expect((await rig.disk()).trials).toEqual([]);
    spy.mockClear();
    expect(await rig.app.actions.saveAssessment(one, t)).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
    const d = await rig.disk(); expect([d.trials.map((x) => x.id), d.assessments[0].results]).toEqual([[t.id], { [key]: true }]);
  });
  it("shows the database's own message when it cannot open", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const message = "Your progress was saved by a newer version of Mimi. It is safe.";
    const store = createAppStore({ openStore: async () => { throw new StoreError("newer", message); }, loadCourse: async () => fixtureCourse(), now: () => clock, requestPersist: async () => null, startOffline: () => ({ retry() {} }), makeBackup, readBackup, shareBackup: async () => ({ ok: true, message: "" }) });
    open.push(store);
    await store.start(); expect(store.view()).toMatchObject({ k: "fatal", message });
  });
  it("shows a fatal screen with a way back when the course or database cannot open", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let fail = true;
    const db = await openStore(`t${n++}`);
    const store = createAppStore({ openStore: async () => { if (fail) throw new Error("x"); return db; }, loadCourse: async () => fixtureCourse(), now: () => clock, requestPersist: async () => null, startOffline: () => ({ retry() {} }), makeBackup, readBackup, shareBackup: async () => ({ ok: true, message: "" }) });
    open.push(store);
    await store.start(); expect(store.view()).toMatchObject({ k: "fatal" });
    fail = false; await store.start(); expect(store.view().k).toBe("ready");
  });
});

describe("assessments", () => {
  it("fixes the order at the start, resumes, and cannot be overwritten once finished", async () => {
    at(0, 20); const name = `t${n++}`; let rig = await launch(name);
    expect(rig.app.today).toMatchObject({ k: "baseline" });
    await rig.app.actions.startAssessment("base-pairs");
    expect(rig.app.route).toBe("assessment"); expect(rig.app.assessmentId).toBe("base-pairs");
    const a = rig.app.progress.assessments[0]; expect(a.order).toHaveLength(160);
    await rig.app.actions.saveAssessment({ ...a, results: { [a.order[0]]: true } });
    rig = await reload(name, rig);
    await rig.app.actions.startAssessment("base-pairs");
    const b = rig.app.progress.assessments.find((x) => x.id === "base-pairs")!;
    expect(b.order).toEqual(a.order); expect(Object.keys(b.results)).toHaveLength(1);
    await rig.app.actions.saveAssessment({ ...b, finishedAt: clock.toISOString() });
    await rig.app.actions.saveAssessment({ ...b, results: {} });
    expect(Object.keys((await rig.disk()).assessments.find((x) => x.id === "base-pairs")!.results)).toHaveLength(1);
  });
});

describe("backup", () => {
  it("export, wipe, restore gives back identical progress, mid-session included", async () => {
    at(1, 20); let text = "";
    const share: Deps["shareBackup"] = async (b) => { text = JSON.stringify(b); return { ok: true, message: "Saved" }; };
    let { name, rig } = await fresh({ shareBackup: share });
    await rig.app.actions.startSession(); await finish(rig);
    at(2, 20); rig = await reload(name, rig, { shareBackup: share });
    await rig.app.actions.startSession(); await toBlock(rig, "dialogue");
    const { cardId } = { cardId: rig.app.progress.cards[0].id };
    await rig.app.actions.report("w000", "予約", "check", cardId);
    expect(await rig.app.actions.exportBackup()).toMatchObject({ ok: true });
    const before = await rig.disk();
    const other = await launch(`t${n++}`);
    const file = new File([text], "mimi.json", { type: "application/json" });
    const p = await other.app.actions.previewBackup(file); if (!p.ok) throw new Error(p.message);
    expect(p.summary).toMatchObject({ cards: before.cards.length, reviews: before.reviews.length, sessions: 1 });
    expect(await other.app.actions.restoreBackup(p.backup)).toMatchObject({ ok: true });
    const by = <T extends { id: string }>(l: T[]) => [...l].sort((x, y) => (x.id < y.id ? -1 : 1));
    const after = await other.disk();
    for (const k of ["cards", "reviews", "trials", "sessions", "assessments", "issues"] as const) expect(by(after[k] as { id: string }[])).toEqual(by(before[k] as { id: string }[]));
    expect(after.active).toEqual(before.active); expect(after.settings).toEqual(before.settings);
    expect(other.app.today.k).toBe("resume");
  });
  it("refuses a damaged file and leaves everything as it was", async () => {
    at(1, 20); let text = "";
    const { rig } = await fresh({ shareBackup: async (b) => { text = JSON.stringify(b); return { ok: true, message: "" }; } });
    await rig.app.actions.startSession(); await finish(rig); await rig.app.actions.exportBackup();
    const before = await rig.disk();
    const bad = await rig.app.actions.previewBackup(new File([text.replace('"good"', '"again"')], "x.json"));
    expect(bad.ok).toBe(false); expect((await rig.disk())).toEqual(before);
  });
  it("a cancelled share sheet does not count as a backup", async () => {
    at(1, 20); const { rig } = await fresh({ shareBackup: async () => ({ ok: false, message: "Not saved" }) });
    await rig.app.actions.exportBackup();
    expect(rig.app.progress.settings.lastBackupAt).toBeNull();
  });
});

describe("two windows", () => {
  const lock = () => { let old: (() => void) | undefined; return () => ({ takeOver: async (lost: () => void) => { old?.(); old = lost; } }); };
  it("the window that opens last takes over, and the first one shows it and writes nothing more", async () => {
    at(1, 20); const over = lock(), name = `two${n++}`;
    const a = await launch(name, over()); await a.app.actions.startAssessment("base-audio");
    const test = a.app.progress.assessments[0]!, [w1, w2] = test.order as [string, string];
    expect(await a.app.actions.saveAssessment({ ...test, typed: { [w1]: "うみ" } })).toBe(true);
    const old = a.app, b = await launch(name, over());
    expect(a.store.view()).toMatchObject({ k: "fatal", title: "Mimi is open in another window" });
    expect(await old.actions.saveAssessment({ ...test, typed: { [w1]: "ふみ", [w2]: "え" } }), "no verdict for what is not stored").toBe(false);
    await b.app.actions.startAssessment("base-audio");
    expect(b.app.progress.assessments).toEqual([{ ...test, typed: { [w1]: "うみ" } }]);
    await a.store.start(); // "Try again" brings this window back
    expect(a.app.progress.assessments).toEqual([{ ...test, typed: { [w1]: "うみ" } }]);
    expect(b.store.view().k).toBe("fatal");
  });
  it("opens no test while the stored ones cannot be read", async () => {
    at(1, 20); const r = await launch(`two${n++}`); vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(r.db, "load").mockRejectedValueOnce(new Error("no"));
    await r.app.actions.startAssessment("base-audio");
    expect([r.app.route, r.app.progress.assessments, r.problem]).toEqual(["today", [], "The test could not be opened. Try again."]);
  });
  it("a download that only started does not count as a backup", async () => {
    at(1, 20); const r = await launch(`two${n++}`, { shareBackup: async () => ({ ok: true, unsure: true, message: "Started" }) });
    await r.app.actions.exportBackup();
    expect(r.app.progress.settings).toMatchObject({ lastBackupAt: null, backupSnoozedAt: clock.toISOString() });
  });
  it("a save that only seemed to fail keeps the first answer, and another one gets no verdict", async () => {
    at(1, 20); const r = await launch(`two${n++}`); vi.spyOn(console, "error").mockImplementation(() => {});
    await r.app.actions.startAssessment("base-pairs");
    const test = r.app.progress.assessments[0]!, key = test.order[0]!, commit = r.db.commit.bind(r.db);
    const trial = { id: `base-pairs/${key}`, contrast: "sokuon" as const, pairId: "p", voice: "held" as const, side: "a" as const, correct: false, heldOut: true, ms: 900, task: "base-pairs" as const };
    vi.spyOn(r.db, "commit").mockImplementationOnce(async (c) => { await commit(c); throw new StoreError("stuck", "x"); });
    const wrong = { ...test, results: { [key]: false } };
    expect(await r.app.actions.saveAssessment(wrong, trial)).toBe(false);
    // The same answer again is simply there, and its trial is not stored twice.
    expect(await r.app.actions.saveAssessment(wrong, trial)).toBe(true);
    expect((await r.disk()).trials).toHaveLength(1);
    // Another answer is refused, and the test opens again from what is stored.
    expect(await r.app.actions.saveAssessment({ ...test, results: { [key]: true } }, { ...trial, correct: true })).toBe(false);
    expect([r.app.route, r.problem]).toEqual(["today", "Your first answer was saved after all, so that one counts. Open it again to go on."]);
    // The message is gone once the learner did what it says.
    await r.app.actions.startAssessment("base-pairs"); expect([r.app.route, r.problem]).toEqual(["assessment", null]);
    const disk = await r.disk(); expect([disk.assessments[0]!.results[key], disk.trials.map((t) => t.correct)]).toEqual([false, [false]]);
  });
  it("a corrected paper score replaces the one whose save only seemed to fail", async () => {
    at(1, 20); const r = await launch(`two${n++}`); vi.spyOn(console, "error").mockImplementation(() => {});
    await r.app.actions.startAssessment("base-paper");
    const test = { ...r.app.progress.assessments[0]!, finishedAt: clock.toISOString() }, commit = r.db.commit.bind(r.db);
    vi.spyOn(r.db, "commit").mockImplementationOnce(async (c) => { await commit(c); throw new StoreError("stuck", "x"); });
    expect(await r.app.actions.saveAssessment({ ...test, note: "12/21" })).toBe(false);
    expect(await r.app.actions.saveAssessment({ ...test, note: "19/21" })).toBe(true);
    expect((await r.disk()).assessments.map((a) => a.note)).toEqual(["19/21"]);
  });
  it("a window that lost its place restores nothing", async () => {
    at(1, 20); const over = lock(), name = `two${n++}`, a = await launch(name, over()), b0 = await makeBackup(a.app.progress, "x", clock.toISOString()), old = a.app;
    const b = await launch(name, over()); await b.app.actions.startAssessment("base-audio");
    expect(await old.actions.restoreBackup(b0)).toMatchObject({ ok: false });
    expect((await b.disk()).assessments).toHaveLength(1);
  });
});
