import type { OfflineState } from "../app/contract.ts";
import type { Problem, SwRequest, SwStatus } from "../sw/protocol.ts";

/*
 * Registers the service worker and reports what it does. "ready" means the worker looked in its cache and found every file.
 * `error` can also be set while `status` is "downloading" (files went missing and are coming back) or "ready"
 * (this version works offline, but a newer one could not be downloaded).
 */
const WHY: Record<Problem, string> = {
  network: "The connection was lost during the download.",
  corrupt: "Some files arrived damaged and were not kept.",
  space: "The files could not be saved. Check that your iPhone has free space.",
};
const EVICTED = "Some offline files are missing or damaged. They are being downloaded again. Your progress is separate.";
const UPDATE_FAILED = "A newer version could not be downloaded yet. This version still works offline, and Mimi will try again.";
const NO_WORKER = "Offline use could not be started. Check your connection, then try again.";

const WAITS = [15_000, 60_000, 300_000], UPDATE_EVERY = 3_600_000, ANSWER_MS = 20_000;
/** Remembers that everything was stored once, so a total loss can be told apart from a first launch. */
const FLAG = "mimi-offline";
const flag = { get: () => { try { return localStorage.getItem(FLAG) === "1"; } catch { return false; } }, set: () => { try { localStorage.setItem(FLAG, "1"); } catch { /* only a nicer message is lost */ } } };

/** ready: a newer version waits for the next launch. failed: the site did not answer although the phone is online. */
export type UpdateCheck = "ready" | "downloading" | "newest" | "offline" | "failed";
type Engine = { retry(): void; check(): Promise<UpdateCheck> };
let engine: Engine | null = null, latest: OfflineState | null = null;
const listeners = new Set<(s: OfflineState) => void>();

/** Starts once and serves everyone who asks: the app, and the screens that appear when the course cannot be opened. */
export function startOffline(cb: (s: OfflineState) => void): { retry(): void; off(): void } {
  listeners.add(cb);
  if (!engine) engine = start(); else if (latest) cb(latest);
  return { retry: () => engine?.retry(), off: () => { listeners.delete(cb); } };
}
/** Asks the site for a newer version now. It is only downloaded, and used from the next launch. */
export const checkForUpdate = (): Promise<UpdateCheck> => engine?.check() ?? Promise.resolve("failed");

function start(): Engine {
  let state: OfflineState = { status: "starting", done: 0, total: 0, bytesDone: 0, bytesTotal: 0, updateReady: false, version: "" };
  const set = (p: Partial<OfflineState>) => { state = latest = { ...state, ...p }; for (const f of [...listeners]) f(state); };
  // The dev server has no service worker.
  if (import.meta.env.DEV || !("serviceWorker" in navigator) || typeof caches === "undefined") { set({ status: "unsupported" }); return { retry() {}, check: async () => "failed" }; }

  const sw = navigator.serviceWorker;
  let reg: ServiceWorkerRegistration | undefined, running = false, rerun = false, discards = 0, fails = 0, timer: ReturnType<typeof setTimeout> | undefined, evicted = false;
  /** When the site last answered whether there is a newer version. `missed`: the latest try got no answer. */
  let checkedAt = 0, missed = false, checking: Promise<UpdateCheck> | null = null;
  let problem: Problem | null = null;
  const watched = new WeakSet<ServiceWorker>();

  const counts = (s: SwStatus) => ({ done: s.done, total: s.total, bytesDone: s.bytesDone, bytesTotal: s.bytesTotal });
  function ask(worker: ServiceWorker, mimi: SwRequest["mimi"], ms?: number): Promise<SwStatus | null> {
    return new Promise((resolve) => {
      const { port1, port2 } = new MessageChannel(), t = ms && setTimeout(() => resolve(null), ms);
      port1.onmessage = (e) => { clearTimeout(t || undefined); port1.close(); resolve(e.data as SwStatus); };
      worker.postMessage({ mimi } satisfies SwRequest, [port2]);
    });
  }

  /** Starts a repair and waits for its end. iOS may stop the worker halfway, and then no answer ever comes, so keep checking. */
  async function repair(w: ServiceWorker): Promise<SwStatus | null> {
    let answer: SwStatus | null = null;
    const reply = ask(w, "repair").then((s) => { answer = s; });
    for (let silent = 0; silent < 5; ) {
      await Promise.race([reply, new Promise((r) => setTimeout(r, 5000))]);
      if (answer) return answer;
      const s = await ask(w, "status", 5000);
      if (s && !s.task) return answer ?? s;
      silent = s ? 0 : silent + 1;
    }
    return null;
  }

  /** News from a worker that is filling its cache. */
  function news(s: SwStatus) {
    if (s.problem) problem = s.problem;
    // A newer version downloads quietly while the current one keeps working.
    // Late news of a repair that is over must not take "ready" back for good, so the worker is asked how things are now.
    if (s.task === "repair" && state.status === "ready") return void run();
    if (s.task === "install" || s.task === "repair") { if (!s.problem) set({ status: "downloading", version: s.version, ...counts(s) }); }
  }
  sw.addEventListener("message", (e) => { if ((e.data as SwStatus | null)?.mimi === "status") news(e.data as SwStatus); });
  sw.startMessages?.();

  const schedule = () => { clearTimeout(timer); timer = setTimeout(() => void run(), WAITS[Math.min(fails++, WAITS.length - 1)]); };
  function failed(message: string) {
    if (state.status === "ready") set({ error: UPDATE_FAILED });
    else set({ status: "error", error: message });
    schedule();
  }

  /** Follows a new worker until it is installed or gives up. */
  function follow(w: ServiceWorker | null) {
    if (!w || watched.has(w)) return;
    watched.add(w);
    problem = null;
    let installed = false;
    // Some browsers drop messages to a page that is not controlled yet, so ask as well.
    const poll = setInterval(() => { if (w.state === "installing") void ask(w, "status", 900).then((s) => { if (s?.task && w.state === "installing") news(s); }); }, 1000);
    const change = () => {
      if (w.state !== "installing") clearInterval(poll);
      if (w.state === "installed" || w.state === "activated") installed = true;
      if (w.state === "installed" && reg?.active && reg.active !== w) { fails = 0; set({ updateReady: true, ...(state.status === "ready" ? { error: undefined } : {}) }); }
      if (w.state === "activated") void look(w).then(() => { if (rerun && !running) { rerun = false; void run(); } });
      if (w.state === "redundant" && !installed) failed(WHY[problem ?? "network"]);
    };
    w.addEventListener("statechange", change);
    change();
  }

  /** Asks the running version whether every file is there, and repairs it if not. */
  async function look(w: ServiceWorker) {
    // An answer from before a file was thrown away says nothing about now. The run that follows asks again.
    const from = discards;
    let s = (await ask(w, "status", 5000)) ?? (await ask(w, "status", 10_000));
    if (from !== discards) { rerun = true; return; }
    if (!s) return failed(NO_WORKER);
    if (s.done < s.total) {
      evicted = true;
      // A file of this version may be gone from the site for good. Then only a newer version helps, so do not wait for the repair.
      void check();
      set({ status: "downloading", version: s.version, ...counts(s), error: EVICTED });
      s = await repair(w);
      if (!s) return failed(NO_WORKER);
    }
    if (s.done < s.total) { set(counts(s)); return failed(WHY[s.problem ?? problem ?? "network"]); }
    if (from !== discards) { rerun = true; return; }
    fails = 0; evicted = false; clearTimeout(timer); flag.set();
    set({ status: "ready", version: s.version, ...counts(s), error: undefined });
  }

  async function register() {
    const r = (reg = await sw.register("sw.js", { updateViaCache: "none" }));
    r.onupdatefound = () => follow(r.installing);
    follow(r.installing);
    if (r.waiting) set({ updateReady: true });
    return r;
  }

  const check = () => (checking ??= lookOnline().finally(() => { checking = null; }));
  /** Only an answer from the site counts as a check. Without one, the next chance is taken at once: online again, or back in front. */
  async function lookOnline(): Promise<UpdateCheck> {
    let r: ServiceWorkerRegistration, t: ReturnType<typeof setTimeout> | undefined;
    try {
      r = reg ?? (await register());
      await Promise.race([r.update(), new Promise((_, no) => { t = setTimeout(() => no(new Error("No answer")), ANSWER_MS); })]);
    } catch { missed = true; return navigator.onLine === false ? "offline" : "failed"; } finally { clearTimeout(t); }
    checkedAt = Date.now(); missed = false;
    follow(r.installing); // A download that fails later is reported by `follow`.
    return r.waiting ? "ready" : r.installing ? "downloading" : "newest";
  }

  async function run() {
    if (running) return;
    running = true; clearTimeout(timer);
    try {
      const known = reg ?? (await sw.getRegistration().catch(() => undefined));
      if (!known?.active && flag.get()) evicted = true;
      if (state.status === "error" || evicted) set({ status: state.status === "error" ? "downloading" : state.status, error: evicted ? EVICTED : undefined });
      let r: ServiceWorkerRegistration;
      try { r = await register(); } catch { if (known?.active) return await look(known.active); return failed(navigator.onLine === false ? WHY.network : NO_WORKER); }
      if (!r.active) { if (state.status !== "error") set({ status: "downloading" }); return; }
      await look(r.active);
      void check();
    } finally { running = false; if (rerun) { rerun = false; void run(); } }
  }

  const again = (online = false) => {
    if (document.visibilityState !== "visible") { missed ||= online; return; }
    if (state.error && state.status !== "downloading") void run();
    else if (state.updateReady || !reg?.active) return;
    else if (online || missed) void check();
    else if (state.status === "ready" && Date.now() - checkedAt > UPDATE_EVERY) void run();
  };
  addEventListener("online", () => again(true));
  // A file is gone, so "ready" is not true until the worker has looked again.
  addEventListener("mimi:discarded", () => { discards++; evicted = true; set({ status: "downloading", error: EVICTED }); if (running) rerun = true; else void run(); });
  document.addEventListener("visibilitychange", () => again());

  void run();
  return {
    retry() {
      fails = 0;
      // A download that is still running, but hangs, belongs to the worker that is installing or repairing.
      for (const w of [reg?.installing, reg?.active]) w?.postMessage({ mimi: "retry" } satisfies SwRequest);
      void run();
    },
    check,
  };
}
