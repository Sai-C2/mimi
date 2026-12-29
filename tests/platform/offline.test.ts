import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OfflineState } from "../../src/app/contract.ts";

/** A stand-in for the browser's side of a service worker: one running version, and a site that may have a newer one. */
class Worker extends EventTarget {
  constructor(public state: string, readonly status: { done: number; total: number }) { super(); }
  postMessage(m: { mimi: string }, ports?: MessagePort[]) { ports?.[0]?.postMessage({ mimi: "status", version: "v1", bytesDone: 0, bytesTotal: 0, task: null, problem: m.mimi === "repair" ? "corrupt" : null, ...this.status }); }
  become(state: string) { this.state = state; this.dispatchEvent(new Event("statechange")); }
}
const net = { online: true, asked: 0, newer: null as Worker | null };
let reg: { active: Worker; installing: Worker | null; waiting: Worker | null; onupdatefound: null | (() => void); update(): Promise<void> };
let win: EventTarget, doc: EventTarget & { visibilityState: string }, offline: typeof import("../../src/platform/offline.ts"), state: OfflineState;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  vi.stubEnv("DEV", false);
  Object.assign(net, { online: true, asked: 0, newer: null });
  win = new EventTarget(); doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  reg = { active: new Worker("activated", { done: 3, total: 3 }), installing: null, waiting: null, onupdatefound: null, async update() {
    net.asked++;
    if (!net.online) throw new TypeError("offline");
    if (net.newer) { reg.installing = net.newer; net.newer = null; reg.onupdatefound?.(); }
  } };
  vi.stubGlobal("document", doc);
  vi.stubGlobal("addEventListener", win.addEventListener.bind(win));
  vi.stubGlobal("caches", {});
  vi.stubGlobal("localStorage", { getItem: () => "1", setItem() {} });
  vi.stubGlobal("navigator", { get onLine() { return net.online; }, serviceWorker: Object.assign(new EventTarget(), { getRegistration: async () => reg, register: async () => reg }) });
  vi.resetModules();
  offline = await import("../../src/platform/offline.ts");
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
/** Message ports answer on real time, so real turns pass too. */
const settle = async (ms = 0) => { for (let i = 0; i < 6; i++) { await new Promise((r) => setImmediate(r)); await vi.advanceTimersByTimeAsync(ms / 6); } };
const start = async () => { offline.startOffline((s) => { state = s; }); await settle(); };
const front = async () => { doc.dispatchEvent(new Event("visibilitychange")); await settle(); };

describe("looking for updates", () => {
  it("asks at once when the phone is online again after a launch without a connection", async () => {
    net.online = false; await start();
    expect([state.status, net.asked]).toEqual(["ready", 1]);
    net.online = true; win.dispatchEvent(new Event("online")); await settle();
    expect(net.asked).toBe(2);
  });

  it("asks again when the app comes to the front after a failed check, and only once an hour after a good one", async () => {
    net.online = false; await start();
    net.online = true; await front(); expect(net.asked).toBe(2);
    await front(); expect(net.asked).toBe(2);
    await settle(3_700_000); await front(); expect(net.asked).toBe(3);
  });

  it("remembers a connection that came back behind a locked screen", async () => {
    await start(); expect(net.asked).toBe(1);
    doc.visibilityState = "hidden"; win.dispatchEvent(new Event("online")); await settle(); expect(net.asked).toBe(1);
    doc.visibilityState = "visible"; await front(); expect(net.asked).toBe(2);
  });

  it("answers the button in Settings: newest, offline, no answer, downloading, ready", async () => {
    await start();
    expect(await offline.checkForUpdate()).toBe("newest");
    net.online = false; expect(await offline.checkForUpdate()).toBe("offline");
    net.online = true;
    const { update } = reg; reg.update = () => new Promise(() => {});
    const slow = offline.checkForUpdate(); await settle(21_000); expect(await slow).toBe("failed");
    reg.update = update;
    const w = (net.newer = new Worker("installing", { done: 1, total: 3 }));
    expect(await offline.checkForUpdate()).toBe("downloading"); expect(state.updateReady).toBe(false);
    reg.installing = null; reg.waiting = w; w.become("installed");
    expect(state).toMatchObject({ status: "ready", updateReady: true });
    expect(await offline.checkForUpdate()).toBe("ready");
  });

  it("does not say ready again when an answer from before a discarded file comes late", async () => {
    const worker = reg.active, real = worker.postMessage.bind(worker); let late: (() => void) | undefined;
    // The first answer waits. It says that all files are there, which was true when it was asked.
    worker.postMessage = (m, ports) => { if (m.mimi === "status" && !late) late = () => real(m, ports); else real(m, ports); };
    const seen: string[] = []; offline.startOffline((s) => { state = s; seen.push(s.status); }); await settle();
    Object.assign(worker.status, { done: 2 }); win.dispatchEvent(new Event("mimi:discarded"));
    const now = { ...worker.status }; Object.assign(worker.status, { done: 3 }); late!(); Object.assign(worker.status, now); await settle();
    expect(seen).not.toContain("ready"); expect(state.status).toBe("error");
  });

  it("stays ready when news of a finished repair comes late", async () => {
    await start(); expect(state.status).toBe("ready");
    const late = Object.assign(new Event("message"), { data: { mimi: "status", version: "v1", done: 3, total: 3, bytesDone: 0, bytesTotal: 0, task: "repair", problem: null } });
    navigator.serviceWorker.dispatchEvent(late); await settle();
    expect(state).toMatchObject({ status: "ready", done: 3 });
    // If a file really is missing, the question finds it.
    Object.assign(reg.active.status, { done: 2 }); navigator.serviceWorker.dispatchEvent(Object.assign(new Event("message"), { data: late.data })); await settle();
    expect(state.status).toBe("error");
  });

  it("finds the newer version while the running one misses a file that cannot come back", async () => {
    reg.active = new Worker("activated", { done: 2, total: 3 });
    const w = (net.newer = new Worker("installing", { done: 1, total: 3 }));
    await start(); expect(net.asked).toBeGreaterThan(0);
    reg.installing = null; reg.waiting = w; w.become("installed");
    expect(state.updateReady).toBe(true);
  });

  it("starts once, however many screens listen", async () => {
    await start();
    const seen: OfflineState[] = [], second = offline.startOffline((s) => seen.push(s));
    expect(seen).toMatchObject([{ status: "ready" }]); await settle(); expect(net.asked).toBe(1);
    second.off(); win.dispatchEvent(new Event("online")); await settle(); expect(seen).toHaveLength(1);
  });
});
