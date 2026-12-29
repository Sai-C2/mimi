import "fake-indexeddb/auto";
import { openDB } from "idb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, StoreError, openStore, reconcile, type Store } from "../../src/platform/db.ts";
import type { Migration } from "../../src/platform/migrations.ts";
import type { Course, Progress } from "../../src/types.ts";
import { card, fullProgress, review } from "./fixtures.ts";

let n = 0;
const fresh = () => `test-${++n}`;
const open: Store[] = [];
const store = async (name: string, options?: Parameters<typeof openStore>[1]) => { const s = await openStore(name, options); open.push(s); return s; };
afterEach(() => { for (const s of open.splice(0)) s.close(); vi.restoreAllMocks(); });

async function dump(name: string) {
  const db = await openDB(name);
  const out: Record<string, unknown> = { version: db.version };
  for (const s of Array.from(db.objectStoreNames)) out[s] = [await db.getAllKeys(s), await db.getAll(s)];
  db.close();
  return out;
}

describe("store", () => {
  it("starts empty with default settings", async () => {
    expect(await (await store(fresh())).load()).toEqual({ cards: [], reviews: [], trials: [], sessions: [], assessments: [], issues: [], settings: DEFAULT_SETTINGS, active: null });
  });

  it("keeps everything across a reopen", async () => {
    const name = fresh(), p = fullProgress(), s = await store(name);
    const { active, settings, ...put } = p;
    await s.commit({ put, active, settings });
    s.close();
    expect(await (await store(name)).load()).toEqual(p);
  });

  it("refuses a duplicate review and cancels the whole change with it", async () => {
    const name = fresh(), s = await store(name);
    await s.commit({ put: { cards: [card("w001:ear", "2026-12-24")], reviews: [review("r1")] }, active: null });
    const before = await dump(name);
    await expect(s.commit({ put: { cards: [card("w001:ear", "2027-01-30")], trials: fullProgress().trials, reviews: [review("r2"), review("r1", { grade: "again" })] }, active: fullProgress().active, settings: { ...DEFAULT_SETTINGS, onboarded: true } })).rejects.toMatchObject({ name: "ConstraintError" });
    expect(await dump(name)).toEqual(before);
    await s.commit({ put: { reviews: [review("r2")] } });
    expect((await s.load()).reviews).toHaveLength(2);
  });

  it("cancels the whole change when one value cannot be stored", async () => {
    const name = fresh(), s = await store(name), before = await dump(name);
    await expect(s.commit({ put: { cards: [card("w001:ear", null), { id: "bad", f: () => {} }] }, settings: { ...DEFAULT_SETTINGS, onboarded: true } })).rejects.toThrow();
    expect(await dump(name)).toEqual(before);
  });

  it("joins the answers of two windows instead of losing the ones of the other", async () => {
    const name = fresh(), a = await store(name), b = await store(name), test = (results: Record<string, boolean>, more: object = {}) => ({ id: "base-audio" as const, startedAt: "2026-12-26T10:00:00.000Z", finishedAt: null, order: ["w001", "w002", "w003"], results, ...more });
    await a.commit({ put: { assessments: [test({ w001: true, w002: false }, { typed: { w002: "うみ" } })] } });
    await b.commit({ put: { assessments: [test({ w001: true, w003: true }, { typed: { w003: "えき" } })] } });
    expect((await a.load()).assessments).toEqual([test({ w001: true, w002: false, w003: true }, { typed: { w002: "うみ", w003: "えき" } })]);
  });

  it("lets a word that is only typed here not touch the finished answer of the other window", async () => {
    const name = fresh(), a = await store(name), b = await store(name), test = (more: object) => ({ id: "base-audio" as const, startedAt: "2026-12-26T10:00:00.000Z", finishedAt: null, order: ["w001", "w002"], results: {}, ...more });
    const whole = test({ results: { w001: true }, choices: { w001: 2 }, typed: { w001: "うみ" } });
    await a.commit({ put: { assessments: [whole] } });
    await b.commit({ put: { assessments: [test({ typed: { w001: "ふみ" } })] } });
    expect((await a.load()).assessments).toEqual([whole]);
    await b.commit({ put: { assessments: [test({ typed: { w002: "や" } })] } });
    expect((await a.load()).assessments).toEqual([{ ...whole, typed: { w001: "うみ", w002: "や" } }]);
  });

  it("never lets a window with an old view replace stored answers", async () => {
    const name = fresh(), a = await store(name), b = await store(name), test = (more: object) => ({ id: "base-audio" as const, startedAt: "2026-12-26T10:00:00.000Z", finishedAt: null, order: ["w001", "w002"], results: {}, ...more });
    const whole = test({ results: { w001: true }, choices: { w001: 2 }, typed: { w001: "うみ" } });
    await a.commit({ put: { assessments: [whole] } });
    // It did not know the test and started a new one.
    await b.commit({ put: { assessments: [test({ startedAt: "2026-12-27T09:00:00.000Z" })] } });
    expect((await a.load()).assessments).toEqual([whole]);
    // It asked a word again that was already answered.
    await b.commit({ put: { assessments: [test({ results: { w001: false }, choices: { w001: 0 }, typed: { w001: "ふみ" } })] } });
    expect((await a.load()).assessments).toEqual([whole]);
    // A word that is typed and waits for its meaning, and listens that are used up.
    await a.commit({ put: { assessments: [{ ...whole, typed: { w001: "うみ", w002: "や" }, choices: { w001: 2, listens: 2 } }] } });
    await b.commit({ put: { assessments: [test({ typed: { w002: "ゆ" }, choices: { listens: 1 } })] } });
    expect((await a.load()).assessments).toEqual([{ ...whole, typed: { w001: "うみ", w002: "や" }, choices: { w001: 2, listens: 2 } }]);
  });

  it("clears the active session only when told to", async () => {
    const s = await store(fresh()), { active } = fullProgress();
    await s.commit({ active });
    await s.commit({ put: { reviews: [review("r1")] } });
    expect((await s.load()).active).toEqual(active);
    await s.commit({ active: null });
    expect((await s.load()).active).toBeNull();
  });

  it("reconnects after the phone drops the connection, without writing a review twice", async () => {
    const s = await store(fresh());
    // Both failure points: before the write, and after it went through but before we heard back.
    const real = IDBDatabase.prototype.transaction;
    let fail = 1;
    vi.spyOn(IDBDatabase.prototype, "transaction").mockImplementation(function (this: IDBDatabase, ...a: Parameters<typeof real>) {
      if (fail-- > 0) throw new DOMException("The database connection is closing.", "InvalidStateError");
      return real.apply(this, a);
    });
    await s.commit({ put: { reviews: [review("r1")] } });
    vi.restoreAllMocks();
    // Same id and content again through the retry path counts as already written.
    fail = 1;
    vi.spyOn(IDBDatabase.prototype, "transaction").mockImplementation(function (this: IDBDatabase, ...a: Parameters<typeof real>) {
      if (fail-- > 0) throw new DOMException("Connection to Indexed Database server lost. Refresh the page to try again", "UnknownError");
      return real.apply(this, a);
    });
    await s.commit({ put: { reviews: [review("r1")] } });
    vi.restoreAllMocks();
    expect((await s.load()).reviews).toEqual([review("r1")]);
  });
});

describe("storage that does not answer", () => {
  /** The next write is queued and never answered, as on an iPhone whose storage process hangs. */
  const hang = (after = false) => {
    const real = IDBObjectStore.prototype.add;
    return vi.spyOn(IDBObjectStore.prototype, "add").mockImplementationOnce(function (this: IDBObjectStore, ...a: Parameters<typeof real>) {
      if (after) real.apply(this, a); // written, but the answer is lost
      else { const spin = () => { const r = this.get("x"); r.onsuccess = spin; }; try { spin(); } catch { /* cancelled */ } } // keeps the transaction open
      return Object.assign(Object.create(IDBRequest.prototype), { addEventListener() {}, removeEventListener() {} });
    });
  };
  it("gives up with a plain message, cancels the write and works again", async () => {
    const name = fresh(), s = await store(name, { answerMs: 100 });
    hang();
    await expect(s.commit({ put: { reviews: [review("r1")] }, active: fullProgress().active })).rejects.toMatchObject({ code: "stuck", message: expect.stringMatching(/did not answer.*Try again/s) });
    expect(await s.load()).toMatchObject({ reviews: [], active: null });
    await s.commit({ put: { reviews: [review("r1", { ms: 9000 })] } });
    expect((await s.load()).reviews).toEqual([review("r1", { ms: 9000 })]);
  });
  it("shows a write that went through without an answer when it is read again", async () => {
    const s = await store(fresh(), { answerMs: 100 });
    hang(true);
    await expect(s.commit({ put: { reviews: [review("r1")] } })).rejects.toMatchObject({ code: "stuck" });
    expect((await s.load()).reviews).toEqual([review("r1")]);
  });
  it("does not wait for ever for the database to open", async () => {
    vi.spyOn(indexedDB, "open").mockImplementation(() => ({}) as never);
    await expect(openStore(fresh(), { answerMs: 50 })).rejects.toMatchObject({ code: "stuck" });
  });
  it("lets go of a connection that opens too late", async () => {
    const s = await store(fresh(), { answerMs: 100 });
    s.close();
    vi.spyOn(indexedDB, "open").mockImplementationOnce(() => ({}) as never);
    await expect(s.load()).rejects.toMatchObject({ code: "stuck" });
    vi.restoreAllMocks();
    expect((await s.load()).reviews).toEqual([]);
  });
});

describe("replaceAll", () => {
  it("saves a snapshot, then replaces everything", async () => {
    const s = await store(fresh()), old = { ...fullProgress(), active: null };
    const { active, settings, ...put } = old;
    await s.commit({ put, active, settings });
    const next: Progress = { ...fullProgress(), cards: [card("w009:ear", "2026-12-30")], reviews: [] };
    await s.replaceAll(next);
    expect(await s.load()).toEqual(next);
    const [snap] = await s.snapshots();
    expect(snap).toMatchObject({ reason: "restore", schemaVersion: 1 });
    // Raw rows come back in id order.
    expect(await s.snapshotData(snap.id)).toEqual({ ...old, assessments: [...old.assessments].sort((a, b) => (a.id < b.id ? -1 : 1)) });
  });

  it("changes nothing when the new data is refused", async () => {
    const name = fresh(), s = await store(name), p = fullProgress(), { active, settings, ...put } = p;
    await s.commit({ put, active, settings });
    const before = await dump(name);
    await expect(s.replaceAll({ ...p, cards: [], trials: [p.trials[0], p.trials[0]] })).rejects.toThrow();
    expect(await dump(name)).toEqual(before);
  });

  it("changes nothing when the snapshot cannot be saved", async () => {
    const name = fresh(), s = await store(name), { active, settings, ...put } = fullProgress();
    await s.commit({ put, active, settings });
    const before = await dump(name), real = IDBObjectStore.prototype.add;
    vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(function (this: IDBObjectStore, ...a: Parameters<typeof real>) {
      if (this.name === "snapshots") throw new DOMException("Full", "QuotaExceededError");
      return real.apply(this, a);
    });
    await expect(s.replaceAll({ ...fullProgress(), cards: [] })).rejects.toMatchObject({ code: "snapshot" });
    vi.restoreAllMocks();
    expect(await dump(name)).toEqual(before);
  });

  it("keeps only the five newest snapshots", async () => {
    const s = await store(fresh());
    for (let i = 0; i < 7; i++) await s.replaceAll({ ...fullProgress(), cards: [card(`w${i}:ear`, null)] });
    const list = await s.snapshots();
    expect(list).toHaveLength(5);
    expect(((await s.snapshotData(list[0].id)) as unknown as Progress).cards[0].id).toBe("w5:ear");
  });
});

/** A made-up schema 0: seconds instead of milliseconds, and no issues or assessments. */
async function makeV0(name: string) {
  const db = await openDB(name, 1, { upgrade(d) { for (const s of ["cards", "reviews", "trials", "sessions"]) d.createObjectStore(s, { keyPath: "id" }); d.createObjectStore("meta"); } });
  await db.put("cards", card("w001:ear", "2026-12-24"));
  await db.put("reviews", { ...review("r1"), ms: undefined, seconds: 5.4 });
  await db.put("meta", { ...DEFAULT_SETTINGS, onboarded: true }, "settings");
  await db.put("meta", 0, "schemaVersion");
  db.close();
}
const v0to1: Migration = (old) => ({
  ...old, assessments: [], issues: [],
  reviews: (old.reviews as { seconds: number }[]).map(({ seconds, ...r }) => ({ ...r, ms: Math.round(seconds * 1000) })),
});

describe("schema changes", () => {
  it("moves schema 0 to 1 and keeps a snapshot from before", async () => {
    const name = fresh();
    await makeV0(name);
    const s = await store(name, { version: 1, migrations: { 0: v0to1 } });
    const p = await s.load();
    expect(p.reviews).toEqual([review("r1")]);
    expect(p.cards).toEqual([card("w001:ear", "2026-12-24")]);
    expect(p).toMatchObject({ issues: [], assessments: [], settings: { onboarded: true } });
    const [snap] = await s.snapshots();
    expect(snap).toMatchObject({ reason: "migration", schemaVersion: 0 });
    expect(((await s.snapshotData(snap.id)) as { reviews: unknown[] }).reviews).toMatchObject([{ id: "r1", seconds: 5.4 }]);
    s.close();
    // Opening again does not migrate again.
    expect((await (await store(name, { version: 1, migrations: {} })).load()).reviews).toEqual([review("r1")]);
  });

  const broken: [string, Record<number, Migration>][] = [
    ["throws", { 0: () => { throw new Error("planted"); } }],
    ["fails halfway through writing", { 0: (o) => ({ ...v0to1(o), trials: [{ id: "a" }, { id: "a" }] }) }],
    ["is missing", {}],
  ];
  it.each(broken)("leaves the old database exactly as it was when a migration %s", async (_what, migrations) => {
    const name = fresh();
    await makeV0(name);
    const before = await dump(name);
    const e = await openStore(name, { version: 1, migrations }).then(() => null, (x: unknown) => x);
    expect(e).toBeInstanceOf(StoreError);
    expect((e as StoreError).code).toBe("migration");
    expect(await dump(name)).toEqual(before);
    // A corrected version can still migrate it.
    expect((await (await store(name, { version: 1, migrations: { 0: v0to1 } })).load()).reviews).toEqual([review("r1")]);
  });

  it("does not migrate when the snapshot cannot be saved", async () => {
    const name = fresh();
    await makeV0(name);
    const before = await dump(name), real = IDBObjectStore.prototype.add;
    vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(function (this: IDBObjectStore, ...a: Parameters<typeof real>) {
      if (this.name === "snapshots") throw new DOMException("Full", "QuotaExceededError");
      return real.apply(this, a);
    });
    await expect(openStore(name, { version: 1, migrations: { 0: v0to1 } })).rejects.toMatchObject({ code: "snapshot" });
    vi.restoreAllMocks();
    expect(await dump(name)).toEqual(before);
  });

  it("refuses a database from a newer version without touching it", async () => {
    const name = fresh(), s = await store(name, { version: 2, migrations: {} }), { active, settings, ...put } = fullProgress();
    await s.commit({ put, active, settings });
    s.close();
    const before = await dump(name);
    await expect(openStore(name)).rejects.toMatchObject({ code: "newer" });
    expect(await dump(name)).toEqual(before);
  });
});

describe("reconcile", () => {
  const course = (...ids: string[]) => ({ contentVersion: "c2", entries: ids.map((id) => ({ id })) }) as unknown as Pick<Course, "contentVersion" | "entries">;

  it("suspends the cards of a removed entry and deletes nothing", async () => {
    const s = await store(fresh()), p = fullProgress(), { active, settings, ...put } = p;
    await s.commit({ put, active, settings });
    await s.commit(reconcile(p, course("w001", "w003"))!);
    const after = await s.load();
    expect(after.cards.map((c) => [c.id, c.suspended])).toEqual([["w001:ear", false], ["w001:eye", false], ["w002:ear", true], ["w003:ear", true]]);
    expect(after.cards.find((c) => c.id === "w002:ear")).toEqual({ ...p.cards[2], suspended: true });
    expect({ ...after, cards: [], settings: null }).toEqual({ ...p, cards: [], settings: null });
    expect(after.settings.contentVersion).toBe("c2");
    // Nothing left to do. When the entry comes back so do its cards, but not a card the learner reported.
    expect(reconcile(after, course("w001", "w003"))).toBeNull();
    expect(reconcile(after, course("w001", "w002", "w003"))?.put?.cards).toEqual([p.cards[2]]);
  });
});
