import { diffDays, nextRollover, studyDay } from "../lib/days.ts";
import { shuffle, rng } from "../lib/rng.ts";
import { applyGrade, makeReview, reviewId, unlockAfter } from "../lib/scheduler.ts";
import { closeSession, currentStep, reduce, startSession } from "../lib/session.ts";
import { testAnswers, wordsMet } from "../lib/measures.ts";
import { testPlan } from "../lib/pairs.ts";
import { todayState } from "../lib/today.ts";
import { reconcile, StoreError, type Change, type Store } from "../platform/db.ts";
import type { makeBackup, readBackup, shareBackup } from "../platform/backup.ts";
import type { ActiveSession, Assessment, AssessmentId, Backup, Course, Progress, SessionEvent, Settings, Step } from "../types.ts";
import type { App, OfflineState, Route } from "./contract.ts";

/** Everything the store needs from outside, so tests can run it with a fake clock and database. */
export type Deps = {
  openStore(): Promise<Store>;
  loadCourse(): Promise<Course>;
  now(): Date;
  startOffline(cb: (s: OfflineState) => void): { retry(): void };
  requestPersist(): Promise<boolean | null>;
  /** Makes this the only window that writes. `lost` is called when another one takes over. */
  takeOver?(lost: () => void): Promise<void>;
  /** Runs a restore. A window that opens meanwhile waits for its end. */
  alone?<T>(work: () => Promise<T>): Promise<T>;
  makeBackup: typeof makeBackup; readBackup: typeof readBackup; shareBackup: typeof shareBackup;
};

export type View =
  | { k: "loading" }
  | { k: "fatal"; title: string; message: string }
  /** `problem` is a plain-language storage failure, shown over the current screen. */
  | { k: "ready"; app: App; problem: string | null };

/** Active time is written at most this often. Every other event is written at once. */
export const TICK_SAVE_MS = 5000;
/** After a failed write, passing time alone looks at the storage again at most this often. A tap always does. */
const RECHECK_MS = 15_000;
const NOT_SAVED = "That could not be saved. Your earlier progress is safe. Check that your iPhone has free space, then try again.";
/** Storage errors that already carry a sentence for the learner. */
const plain = (e: unknown, otherwise: string) => (e instanceof StoreError ? e.message : otherwise);
const OFFLINE_START: OfflineState = { status: "starting", done: 0, total: 0, bytesDone: 0, bytesTotal: 0, updateReady: false, version: "" };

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

/** Both minimal-pair tests play the same sounds. Day 15 has its own order, so the order of day 0 cannot help. */
export const PAIR_TEST_SEED = 20260;

export function createAppStore(deps: Deps) {
  let db: Store, course: Course, progress: Progress;
  let view: View = { k: "loading" };
  let route: Route = "today", assessmentId: AssessmentId | null = null, day = "", problem: string | null = null;
  let offline = OFFLINE_START, retryOffline = () => {};
  let savedTickAt = 0, rolloverTimer: ReturnType<typeof setTimeout> | undefined, disposed = false;
  /** Another window took over. This one shows that and writes nothing more. */ let closed = false, following = false;
  const subs = new Set<(v: View) => void>();
  const iso = () => deps.now().toISOString();
  const uid = () => crypto.randomUUID();

  /* ── View ── */
  const publish = (v: View) => { view = v; for (const f of subs) f(v); };
  function emit() {
    if (!progress || disposed || closed) return;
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
  /** `clock` marks changes that only count time. */
  const inQueue = <T>(fn: () => Promise<T>, clock = false): Promise<T> => {
    const r = tail.then(async () => { if (unsure && !(clock && Math.abs(deps.now().getTime() - lookedAt) < RECHECK_MS)) await lookAgain(); return fn(); });
    tail = r.catch(() => {});
    return r;
  };
  /** A write failed. It may still have reached the disk, so the disk is read before anything else is written. That way nothing is stored twice. */
  let unsure = false, lookedAt = 0;
  async function lookAgain() {
    try {
      const p = await db.load(), mine = progress.active;
      if (mine && p.active?.id === mine.id) {
        // Time is written every few seconds, so memory may have a little more of it.
        const ms = { ...p.active.ms };
        for (const k of Object.keys(ms) as (keyof typeof ms)[]) ms[k] = Math.max(ms[k], mine.ms[k]);
        p.active = { ...p.active, ms };
      }
      progress = p; unsure = false; problem = null;
      if (!progress.active && route === "session") route = "today";
      await fitToCourse();
    } catch (e) { console.error("Storage still fails", e); problem = plain(e, NOT_SAVED); }
    lookedAt = deps.now().getTime();
    emit();
  }
  /** Writes one transaction, then updates memory. On failure nothing changes and the screen stays. */
  async function commit(c: Change): Promise<boolean> {
    if (unsure || closed) return false;
    try { await db.commit(c); }
    catch (e) { console.error("Commit failed", e); unsure = true; lookedAt = deps.now().getTime(); problem = plain(e, NOT_SAVED); emit(); return false; }
    progress = applied(progress, c); problem = null;
    // Another window's answers were joined in, so memory takes what is really stored.
    if (c.put?.assessments) try { progress = { ...progress, assessments: (await db.load()).assessments }; } catch (e) { console.error("The tests could not be read again", e); }
    if (c.active !== undefined) savedTickAt = deps.now().getTime();
    emit();
    return true;
  }

  /* ── Session helpers ── */
  const stored = (a: ActiveSession, cardId: string) => { const id = reviewId(a.id, cardId); return progress.reviews.some((r) => r.id === id); };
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

  /** Fits stored progress to the installed course, and moves an unfinished session past anything that is no longer there. */
  async function fitToCourse() {
    const base = reconcile(progress, course), change: Change = { ...base, put: { ...base?.put } };
    const was = progress.active;
    if (was) {
      const usable = new Set(applied(progress, change).cards.filter((c) => !c.suspended).map((c) => c.id));
      let a = was;
      if (course.dialogues.some((d) => d.id === was.dialogueId)) {
        for (const id of new Set([...a.reviews, ...a.fresh, ...a.misses])) if (!usable.has(id)) a = reduce(a, { e: "cardGone", cardId: id }, course);
      }
      if (a !== was || !course.dialogues.some((d) => d.id === was.dialogueId)) {
        const closing = a.ended || a === was;
        change.active = closing ? null : a;
        if (closing) change.put!.sessions = [closeSession(a, deps.now())];
      }
    }
    if (!progress.settings.installedAt) change.settings = { ...(change.settings ?? progress.settings), installedAt: iso() };
    if (change.put!.cards || change.settings || change.active !== undefined) await commit(change);
  }

  function newAssessment(id: AssessmentId): Assessment {
    const at = iso(), seed = `${id} ${at}`;
    const order =
      id === "base-audio" ? shuffle(course.entries.map((e) => e.id), rng(seed))
      : id === "final-audio" ? shuffle(wordsMet(progress).filter((w) => course.entries.some((e) => e.id === w)), rng(seed))
      : id === "base-pairs" || id === "final-pairs" ? testPlan(course, id === "final-pairs" ? `${PAIR_TEST_SEED}.final` : PAIR_TEST_SEED)
      : id === "base-dialogue" ? course.tests.a.questions.map((_, i) => String(i))
      : id === "final-dialogue" ? course.tests.b.questions.map((_, i) => String(i))
      : [];
    return { id, startedAt: at, finishedAt: null, day, order, results: {} };
  }

  /** The first answer was stored although saving seemed to fail. The learner sees that and goes on from what is stored. */
  function savedBefore(): false { route = "today"; assessmentId = null; problem = "Your first answer was saved after all, so that one counts. Open it again to go on."; emit(); return false; }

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
      if (progress.active) { if (!unsure) problem = null; route = "session"; emit(); return; }
      if (todayState(progress, course, day).k !== "ready") return;
      const { active, newCards } = startSession(progress, course, day, deps.now());
      if (await commit({ active, put: { cards: newCards } })) { route = "session"; emit(); }
    }),
    grade: (cardId, grade, info, advance = true) => inQueue(async () => {
      const a = progress.active; if (!a) return false;
      const step = currentStep(a, course);
      if (step.k !== "card" || step.phase === "reask" || step.cardId !== cardId || a.pending || stored(a, cardId)) {
        const was = progress.reviews.find((r) => r.id === reviewId(a.id, cardId));
        return was && was.grade !== grade ? savedBefore() : !!was;
      }
      const card = progress.cards.find((c) => c.id === cardId), entry = card && course.entries.find((e) => e.id === card.entryId);
      if (!card || !entry) return false;
      const at = iso(), ms = Number.isFinite(info.ms) ? Math.max(0, Math.round(info.ms)) : 0;
      const review = makeReview(card, { ...info, ms, grade, at, day: a.day, sessionId: a.id });
      const next = applyGrade(card, grade, a.day);
      const cards = [next, ...unlockAfter(next, entry, review, progress.cards, at)];
      return saveActive(reduce(a, { e: "graded", cardId, grade, advance }, course), { cards, reviews: [review] });
    }),
    next: (cardId) => actions.event({ e: "next", cardId }),
    event: (e: SessionEvent) => inQueue(async () => {
      const a = progress.active; if (!a) return;
      const b = reduce(a, e, course);
      if (b === a) return;
      const place = (x: ActiveSession) => { const { remainingMs: _r, ...rest } = currentStep(x, course) as Step & { remainingMs?: number }; return JSON.stringify([x.block, x.ended, rest]); };
      // Without storage the clock goes on in memory, but nothing that changes the screen happens unsaved.
      if (unsure && e.e === "tick") { if (place(a) === place(b)) { progress = { ...progress, active: b }; emit(); } return; }
      // Time alone is written every few seconds. Anything that changes what is on screen is written at once.
      if (e.e !== "tick" || place(a) !== place(b)) await saveActive(b);
      else if (Math.abs(deps.now().getTime() - savedTickAt) >= TICK_SAVE_MS) await commit({ active: b });
      else { progress = { ...progress, active: b }; emit(); }
    }, e.e === "tick"),
    trial: (t, pos) => inQueue(async () => {
      if (progress.trials.some((x) => x.id === t.id)) return true;
      const put = { trials: [{ ...t, at: iso() }] }, a = progress.active;
      return a ? saveActive(reduce(a, { e: "practicePos", pos }, course), put) : commit({ put });
    }),
    startAssessment: (id) => inQueue(async () => {
      await checkDay();
      // The disk is asked first. Without its answer no test opens, because a stored one could be started twice.
      try { const { assessments } = await db.load(); progress = { ...progress, assessments }; } catch (e) { console.error("The tests could not be read again", e); problem = plain(e, "The test could not be opened. Try again."); emit(); return; }
      const old = progress.assessments.find((x) => x.id === id);
      if (!old && !(await commit({ put: { assessments: [newAssessment(id)] } }))) return;
      if (!unsure) problem = null;
      assessmentId = id; route = "assessment"; emit();
    }),
    saveAssessment: (a, trial) => inQueue(async () => {
      const old = progress.assessments.find((x) => x.id === a.id);
      // The paper score is the learner's own note, so the last one typed counts.
      if (old?.finishedAt) return a.finishedAt && a.note !== old.note ? commit({ put: { assessments: [{ ...old, note: a.note }] } }) : true;
      // A save that seemed to fail may have reached the disk. Then that answer counts, and no verdict is shown for another one.
      const other = <T>(x: Record<string, T> | undefined, y: Record<string, T> | undefined) => Object.entries(x ?? {}).some(([k, v]) => y && k in y && y[k] !== v && k !== "listens" && k !== "skipped");
      if (old && (other(old.results, a.results) || other(old.typed, a.typed) || other(old.choices, a.choices))) return savedBefore();
      const known = trial && progress.trials.some((t) => t.id === trial.id);
      const ok = await commit({ put: { assessments: [a], ...(trial && !known ? { trials: [{ ...trial, at: iso() }] } : {}) } });
      return ok && progress.assessments.find((x) => x.id === a.id)?.startedAt === a.startedAt;
    }),
    report: (ref, label, note, cardId) => inQueue(async () => {
      const card = cardId ? progress.cards.find((c) => c.id === cardId) : undefined;
      const issue = { id: uid(), at: iso(), ref, label, note: note.trim(), ...(card ? { cardId: card.id } : {}), resolved: false };
      const extra = { issues: [issue], ...(card ? { cards: [{ ...card, suspended: true }] } : {}) };
      const a = progress.active, b = a && card ? reduce(a, { e: "cardGone", cardId: card.id }, course) : a;
      return b && b !== a ? saveActive(b, extra) : commit({ put: extra });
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
        // A download that only started is no backup yet, so Mimi asks again the next day.
        if (r.ok) await actions.saveSettings(r.unsure ? { backupSnoozedAt: at } : { lastBackupAt: at });
        return r;
      } catch (e) { console.error("Backup failed", e); return { ok: false, message: "The backup could not be made. Your progress is still on this iPhone." }; }
    },
    async previewBackup(file) {
      try {
        const r = await deps.readBackup(await file.text());
        if (!r.ok) return r;
        const b = r.backup;
        return { ok: true, backup: b, summary: { exportedAt: b.exportedAt, cards: b.cards.length, reviews: b.reviews.length, sessions: b.sessions.length, trials: b.trials.length, answers: testAnswers(b.assessments) } };
      } catch (e) { console.error("Reading a backup failed", e); return { ok: false, message: "This file could not be read. Nothing was changed." }; }
    },
    restoreBackup: (b: Backup) => inQueue(() => (deps.alone ?? ((f) => f()))(async () => {
      if (closed) return { ok: false, message: "Mimi is open in another window, so nothing was restored." };
      const { cards, reviews, trials, sessions, assessments, issues, active, settings } = b;
      try {
        // The storage promise belongs to this device, not to the file.
        await db.replaceAll({ cards, reviews, trials, sessions, assessments, issues, active, settings: { ...settings, persisted: progress.settings.persisted } });
      } catch (e) { console.error("Restore failed", e); unsure = true; lookedAt = deps.now().getTime(); return { ok: false, message: plain(e, "The backup could not be restored. Nothing was changed.") }; }
      try { progress = await db.load(); }
      catch (e) { console.error("Reading the restored data failed", e); unsure = true; return { ok: true, message: "Backup restored. Close Mimi completely and open it again to see it." }; }
      unsure = false; problem = null; assessmentId = null;
      if (route === "session" || route === "assessment") route = "today";
      await fitToCourse(); await checkDay(); emit();
      return { ok: true, message: "Backup restored." };
    })),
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
      await deps.takeOver?.(() => { closed = true; publish({ k: "fatal", title: "Mimi is open in another window", message: "Your progress is safe. To go on in this window, press Try again. The other one then stops." }); });
      closed = false; route = "today"; assessmentId = null;
      db ??= await deps.openStore();
      progress = await db.load(); unsure = false;
    } catch (e) {
      console.error("Storage failed", e);
      publish({ k: "fatal", title: "Your progress could not be opened", message: plain(e, "Nothing was deleted. Close Mimi completely, open it again, and check that your iPhone has free space.") }); return;
    }
    day = studyDay(deps.now());
    try { await inQueue(async () => { await checkDay(); await fitToCourse(); }); }
    catch (e) { console.error("Launch checks failed", e); publish({ k: "fatal", title: "Mimi could not start", message: "Nothing was deleted. Close Mimi completely and open it again." }); return; }
    emit();
    if (!following) { following = true; retryOffline = deps.startOffline((s) => { offline = s; emit(); }).retry; }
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
