import { diffDays, nextRollover, studyDay } from "../lib/days.ts";
import { applyGrade, unlockAfter } from "../lib/scheduler.ts";
import { closeSession, currentStep, reduce, startSession } from "../lib/session.ts";
import { testPlan } from "../lib/pairs.ts";
import { todayState } from "../lib/today.ts";
import type { Store } from "../platform/db.ts";
import type { makeBackup, readBackup, shareBackup } from "../platform/backup.ts";
import type { ActiveSession, Assessment, AssessmentId, Backup, Card, Course, Progress, Review, SessionEvent, Settings, Step } from "../types.ts";
import type { App, OfflineState, Route } from "./contract.ts";

/** Everything the store needs from outside, so tests can run it with a fake clock and database. */
export type Deps = {
  openStore(): Promise<Store>;
  loadCourse(): Promise<Course>;
  now(): Date;
  startOffline(cb: (s: OfflineState) => void): { retry(): void };
  requestPersist(): Promise<boolean | null>;
  makeBackup: typeof makeBackup; readBackup: typeof readBackup; shareBackup: typeof shareBackup;
};

export type View =
  | { k: "loading" }
  | { k: "fatal"; title: string; message: string }
  /** `problem` is a plain-language storage failure, shown over the current screen. */
  | { k: "ready"; app: App; problem: string | null };

type Change = Parameters<Store["commit"]>[0];

/** Active time is written at most this often. Every other event is written at once. */
export const TICK_SAVE_MS = 5000;
const NOT_SAVED = "That could not be saved. Your earlier progress is safe. Check that your iPhone has free space, then try again.";
const OFFLINE_START: OfflineState = { status: "starting", done: 0, total: 0, bytesDone: 0, bytesTotal: 0, updateReady: false, version: "" };

/** One review per card per session. The fixed id makes the database refuse a duplicate even if this file has a bug. */
const reviewId = (a: ActiveSession, cardId: string) => `${a.id}:${cardId}`;
const put = <T extends { id: string }>(list: T[], items: T[]): T[] => {
  if (!items.length) return list;
  const m = new Map(items.map((x) => [x.id, x]));
  const out = list.map((x) => { const y = m.get(x.id); if (y) m.delete(x.id); return y ?? x; });
  return [...out, ...m.values()];
};
/** Memory after a commit. Only called once the transaction has succeeded. */
const applied = (p: Progress, c: Change): Progress => {
  const n: Progress = { ...p };
  const w = (c.put ?? {}) as Partial<Pick<Progress, "cards" | "reviews" | "trials" | "sessions" | "assessments" | "issues">>;
  if (w.cards) n.cards = put(p.cards, w.cards);
  if (w.reviews) n.reviews = [...p.reviews, ...w.reviews];
  if (w.trials) n.trials = put(p.trials, w.trials);
  if (w.sessions) n.sessions = put(p.sessions, w.sessions);
  if (w.assessments) n.assessments = put(p.assessments, w.assessments);
  if (w.issues) n.issues = put(p.issues, w.issues);
  if (c.active !== undefined) n.active = c.active;
  if (c.settings) n.settings = c.settings;
  return n;
};

/** Small seeded shuffle, so an assessment order is random but reproducible from its seed. */
function shuffled<T>(list: T[], seed: number): T[] {
  const a = [...list]; let s = seed >>> 0;
  for (let i = a.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((s / 2 ** 32) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** Both minimal-pair tests use the same seed: day 15 repeats the day 0 test exactly. */
export const PAIR_TEST_SEED = 20260;

/** Words first shown in sessions 1 to 7, in the order they were met. */
export function wordsMet(p: Progress, sessions = 7): string[] {
  const early = new Set(p.sessions.filter((s) => s.n <= sessions).map((s) => s.id));
  const cards = new Map(p.cards.map((c) => [c.id, c]));
  return [...new Set(p.reviews.filter((r) => r.first && early.has(r.sessionId) && cards.get(r.cardId)?.type === "ear").map((r) => cards.get(r.cardId)!.entryId))];
}

export function createAppStore(deps: Deps) {
  let db: Store, course: Course, progress: Progress;
  let view: View = { k: "loading" };
  let route: Route = "today", assessmentId: AssessmentId | null = null, day = "", problem: string | null = null;
  let offline = OFFLINE_START, retryOffline = () => {};
  let savedTickAt = 0, rolloverTimer: ReturnType<typeof setTimeout> | undefined, disposed = false;
  const subs = new Set<(v: View) => void>();
  const iso = () => deps.now().toISOString();
  const uid = () => crypto.randomUUID();

  /* ── View ── */
  const publish = (v: View) => { view = v; for (const f of subs) f(v); };
  function emit() {
    if (!progress || disposed) return;
    let today: App["today"] | undefined, step: Step | null | undefined;
    const p = progress, d = day;
    publish({
      k: "ready", problem,
      app: {
        course, progress: p, route, offline, assessmentId, day: d, actions,
        get today() { return (today ??= todayState(p, course, d)); },
        get step() { return step === undefined ? (step = p.active ? currentStep(p.active, course) : null) : step; },
      },
    });
  }

  /* ── One change at a time ── */
  let tail: Promise<unknown> = Promise.resolve();
  const inQueue = <T>(fn: () => Promise<T>): Promise<T> => { const r = tail.then(fn); tail = r.catch(() => {}); return r; };
  /** Writes one transaction, then updates memory. On failure nothing changes and the screen stays. */
  async function commit(c: Change): Promise<boolean> {
    try { await db.commit(c); } catch (e) { console.error("Commit failed", e); problem = NOT_SAVED; emit(); return false; }
    progress = applied(progress, c); problem = null;
    if (c.active !== undefined) savedTickAt = deps.now().getTime();
    emit();
    return true;
  }

  /* ── Session helpers ── */
  const reviewOf = (a: ActiveSession, cardId: string): Review | undefined => { const id = reviewId(a, cardId); return progress.reviews.find((r) => r.id === id); };
  /** The review already stored for the scheduled card on screen, when the learner is still reading its answer. */
  const answered = (a: ActiveSession): Review | undefined => {
    const s = currentStep(a, course);
    return s.k === "card" && s.phase !== "reask" ? reviewOf(a, s.cardId) : undefined;
  };
  /** Writes the new session state, or closes the session when it has ended. */
  const activeChange = (a: ActiveSession): Change => (a.ended ? { active: null, put: { sessions: [closeSession(a, deps.now())] } } : { active: a });
  async function saveActive(a: ActiveSession, extra: Change["put"] = {}) {
    const c = activeChange(a);
    const ok = await commit({ ...c, put: { ...extra, ...c.put } });
    if (ok && a.ended && route === "session") { route = "today"; day = studyDay(deps.now()); emit(); }
    return ok;
  }
  async function flush() {
    if (progress?.active) await commit({ active: progress.active });
  }

  /** Recomputes the study day. A session from an earlier day is closed as partial and keeps its grades. */
  async function checkDay() {
    if (!progress) return;
    const d = studyDay(deps.now()), a = progress.active;
    if (a && diffDays(a.day, d) > 0) {
      if (!(await commit({ active: null, put: { sessions: [closeSession(a, deps.now())] } }))) return;
      if (route === "session") route = "today";
    }
    if (d !== day) { day = d; emit(); }
    armRollover();
  }
  /** Left open on Today overnight, the page still turns over at 4 a.m. A session in progress finishes under the day it started. */
  function armRollover() {
    clearTimeout(rolloverTimer);
    const wait = nextRollover(deps.now()).getTime() - deps.now().getTime() + 1000;
    rolloverTimer = setTimeout(() => { if (route === "session") armRollover(); else void inQueue(checkDay); }, Math.min(Math.max(wait, 1000), 2 ** 31 - 1));
    (rolloverTimer as { unref?(): void }).unref?.();
  }

  /** Brings stored progress in line with the installed course. Never deletes anything. */
  async function reconcile() {
    const entries = new Set(course.entries.map((e) => e.id));
    const open = new Set(progress.issues.filter((i) => !i.resolved && i.cardId).map((i) => i.cardId!));
    const cards: Card[] = [];
    for (const c of progress.cards) {
      const suspended = !entries.has(c.entryId) || open.has(c.id);
      if (suspended !== c.suspended) cards.push({ ...c, suspended });
    }
    const change: Change = { put: { cards } };
    let a = progress.active;
    if (a) {
      const known = new Set(progress.cards.map((c) => c.id)), gone = new Set(cards.filter((c) => c.suspended).map((c) => c.id));
      const dialogue = course.dialogues.some((d) => d.id === a!.dialogueId);
      if (!dialogue) { change.active = null; change.put!.sessions = [closeSession(a, deps.now())]; }
      else {
        for (const id of [...a.reviews, ...a.fresh, ...a.misses]) if (gone.has(id) || !known.has(id)) a = reduce(a, { e: "cardGone", cardId: id }, course);
        // Reloaded while reading an answer: that card is already recorded, so move past it.
        const r = answered(a);
        if (r) a = reduce(a, { e: "graded", cardId: r.cardId, grade: r.grade }, course);
        if (a !== progress.active) Object.assign(change, a.ended ? { active: null, put: { ...change.put, sessions: [closeSession(a, deps.now())] } } : { active: a });
      }
    }
    const s = progress.settings;
    if (s.contentVersion !== course.contentVersion || !s.installedAt) change.settings = { ...s, contentVersion: course.contentVersion, installedAt: s.installedAt ?? iso() };
    if (cards.length || change.settings || change.active !== undefined) await commit(change);
  }

  function newAssessment(id: AssessmentId): Assessment {
    const at = iso(), seed = deps.now().getTime();
    const order =
      id === "base-audio" ? shuffled(course.entries.map((e) => e.id), seed)
      : id === "final-audio" ? shuffled(wordsMet(progress).filter((w) => course.entries.some((e) => e.id === w)), seed)
      : id === "base-pairs" || id === "final-pairs" ? testPlan(course, PAIR_TEST_SEED)
      : id === "base-dialogue" ? course.tests.a.questions.map((_, i) => String(i))
      : id === "final-dialogue" ? course.tests.b.questions.map((_, i) => String(i))
      : [];
    return { id, startedAt: at, finishedAt: null, day, order, results: {} };
  }

  const actions: App["actions"] = {
    go(r) {
      if (r === route) return;
      const from = route;
      if (r === "session" && !progress.active) return;
      if (r === "assessment" && !assessmentId) return;
      route = r; if (r !== "assessment") assessmentId = null;
      emit();
      void inQueue(async () => { if (from === "session") await flush(); await checkDay(); });
    },
    startSession: () => inQueue(async () => {
      await checkDay();
      if (progress.active) { route = "session"; emit(); return; }
      if (progress.sessions.some((s) => s.date === day)) return;
      const { active, newCards } = startSession(progress, course, day, deps.now());
      if (await commit({ active, put: { cards: newCards } })) { route = "session"; emit(); }
    }),
    grade: (cardId, grade, info, advance = true) => inQueue(async () => {
      const a = progress.active; if (!a) return;
      const step = currentStep(a, course);
      if (step.k !== "card" || step.phase === "reask" || step.cardId !== cardId || reviewOf(a, cardId)) return;
      const card = progress.cards.find((c) => c.id === cardId), entry = card && course.entries.find((e) => e.id === card.entryId);
      if (!card || !entry) return;
      const at = iso();
      const review: Review = {
        id: reviewId(a, cardId), cardId, at, grade, ms: Math.max(0, Math.round(info.ms)), replays: info.replays, ...(info.typed === undefined ? {} : { typed: info.typed }),
        day: a.day, gap: card.lastDay ? diffDays(card.lastDay, a.day) : null, first: !card.lastDay, sessionId: a.id,
      };
      const next = applyGrade(card, grade, a.day);
      const cards = [next, ...unlockAfter(next, entry, review, put(progress.cards, [next]), at)];
      if (advance) await saveActive(reduce(a, { e: "graded", cardId, grade }, course), { cards, reviews: [review] });
      else await commit({ active: a, put: { cards, reviews: [review] } });
    }),
    next: (cardId) => inQueue(async () => {
      const a = progress.active, r = a && answered(a);
      if (a && r?.cardId === cardId) await saveActive(reduce(a, { e: "graded", cardId, grade: r.grade }, course));
    }),
    event: (e: SessionEvent) => inQueue(async () => {
      const a = progress.active; if (!a) return;
      let b = reduce(a, e, course);
      if (b === a) return;
      if (e.e !== "tick") { await saveActive(b); return; }
      const before = currentStep(a, course), changed = b.ended || b.block !== a.block || JSON.stringify(currentStep(b, course)) !== JSON.stringify(before);
      if (changed && before.k !== "stay") {
        // Time ran out while the learner was reading an answer: keep that answer's place in the session.
        const r = answered(a);
        if (r) b = reduce(reduce(a, { e: "graded", cardId: r.cardId, grade: r.grade }, course), e, course);
        await saveActive(b);
      } else if (deps.now().getTime() - savedTickAt >= TICK_SAVE_MS) await commit({ active: b });
      else { progress = { ...progress, active: b }; emit(); }
    }),
    trial: (t) => inQueue(async () => { await commit({ put: { trials: [{ ...t, id: uid(), at: iso() }] } }); }),
    startAssessment: (id) => inQueue(async () => {
      await checkDay();
      const old = progress.assessments.find((x) => x.id === id);
      if (old?.finishedAt) return;
      if (!old && !(await commit({ put: { assessments: [newAssessment(id)] } }))) return;
      assessmentId = id; route = "assessment"; emit();
    }),
    saveAssessment: (a) => inQueue(async () => {
      const old = progress.assessments.find((x) => x.id === a.id);
      if (old?.finishedAt) return;
      await commit({ put: { assessments: [a] } });
    }),
    report: (ref, label, note, cardId) => inQueue(async () => {
      const card = cardId ? progress.cards.find((c) => c.id === cardId) : undefined;
      const issue = { id: uid(), at: iso(), ref, label, note: note.trim(), ...(card ? { cardId: card.id } : {}), resolved: false };
      const extra = { issues: [issue], ...(card ? { cards: [{ ...card, suspended: true }] } : {}) };
      const a = progress.active, b = a && card ? reduce(a, { e: "cardGone", cardId: card.id }, course) : a;
      if (b && b !== a) await saveActive(b, extra); else await commit({ put: extra });
    }),
    resolveIssue: (id) => inQueue(async () => {
      const issue = progress.issues.find((i) => i.id === id);
      if (!issue || issue.resolved) return;
      const card = issue.cardId ? progress.cards.find((c) => c.id === issue.cardId) : undefined;
      const others = progress.issues.some((i) => i.id !== id && !i.resolved && i.cardId === issue.cardId);
      const back = card && !others && course.entries.some((e) => e.id === card.entryId);
      await commit({ put: { issues: [{ ...issue, resolved: true }], ...(back ? { cards: [{ ...card, suspended: false }] } : {}) } });
    }),
    saveSettings: (patch: Partial<Settings>) => inQueue(async () => { await commit({ settings: { ...progress.settings, ...patch } }); }),
    async exportBackup() {
      try {
        await tail;
        const at = iso(), stamped = { ...progress, settings: { ...progress.settings, lastBackupAt: at } };
        const r = await deps.shareBackup(await deps.makeBackup(stamped, course.contentVersion, at));
        if (r.ok) await actions.saveSettings({ lastBackupAt: at });
        return r;
      } catch (e) { console.error("Backup failed", e); return { ok: false, message: "The backup could not be made. Your progress is still on this iPhone." }; }
    },
    async previewBackup(file) {
      try {
        const r = await deps.readBackup(await file.text());
        if (!r.ok) return r;
        const b = r.backup;
        return { ok: true, backup: b, summary: { exportedAt: b.exportedAt, cards: b.cards.length, reviews: b.reviews.length, sessions: b.sessions.length, trials: b.trials.length } };
      } catch (e) { console.error("Reading a backup failed", e); return { ok: false, message: "This file could not be read. Nothing was changed." }; }
    },
    restoreBackup: (b: Backup) => inQueue(async () => {
      const { cards, reviews, trials, sessions, assessments, issues, active, settings } = b;
      try {
        // The storage promise belongs to this device, not to the file.
        await db.replaceAll({ cards, reviews, trials, sessions, assessments, issues, active, settings: { ...settings, persisted: progress.settings.persisted } });
      } catch (e) { console.error("Restore failed", e); return { ok: false, message: "The backup could not be restored. Nothing was changed." }; }
      progress = await db.load(); problem = null; assessmentId = null;
      if (route === "session" || route === "assessment") route = "today";
      await reconcile(); await checkDay(); emit();
      return { ok: true, message: "Backup restored." };
    }),
    retryOffline: () => retryOffline(),
  };

  /* ── Life cycle ── */
  async function start() {
    publish({ k: "loading" });
    try {
      course = await deps.loadCourse();
    } catch (e) {
      console.error("Course failed", e);
      publish({ k: "fatal", title: "The lessons did not load", message: "Your progress is safe. Check your connection and try again." }); return;
    }
    try {
      db ??= await deps.openStore();
      progress = await db.load();
    } catch (e) {
      console.error("Storage failed", e);
      publish({ k: "fatal", title: "Your progress could not be opened", message: "Nothing was deleted. Close Mimi completely, open it again, and check that your iPhone has free space." }); return;
    }
    day = studyDay(deps.now());
    try { await inQueue(async () => { await checkDay(); await reconcile(); }); }
    catch (e) { console.error("Launch checks failed", e); publish({ k: "fatal", title: "Mimi could not start", message: "Nothing was deleted. Close Mimi completely and open it again." }); return; }
    emit();
    retryOffline = deps.startOffline((s) => { offline = s; emit(); }).retry;
    if (progress.settings.persisted !== true) void deps.requestPersist().then((persisted) => { if (persisted !== progress.settings.persisted) void actions.saveSettings({ persisted }); }, () => {});
  }

  return {
    start, actions,
    view: () => view,
    subscribe(fn: (v: View) => void) { subs.add(fn); return () => { subs.delete(fn); }; },
    dismissProblem() { problem = null; emit(); },
    /** The page went to the background or is about to close. */
    hidden: () => inQueue(flush),
    /** The page came back. */
    shown: () => inQueue(checkDay),
    /** Resolves once every queued change has been written. */
    idle: () => tail.then(() => {}),
    dispose() { disposed = true; clearTimeout(rolloverTimer); subs.clear(); },
  };
}
export type AppStore = ReturnType<typeof createAppStore>;
