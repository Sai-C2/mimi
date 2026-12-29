import { openDB, type IDBPDatabase, type IDBPTransaction } from "idb";
import { SCHEMA_VERSION, type ActiveSession, type Assessment, type Card, type Course, type Progress, type Settings } from "../types.ts";
import { canonicalJson } from "./canonical.ts";
import { migrate, type RawProgress, type SchemaOptions } from "./migrations.ts";

export const DATA_STORES = ["cards", "reviews", "trials", "sessions", "assessments", "issues"] as const;
export type StoreName = (typeof DATA_STORES)[number];
const ALL_STORES = [...DATA_STORES, "meta"];
/** Reviews are never edited, so they are added. A duplicate id cancels the whole change. */
const APPEND_ONLY: ReadonlySet<string> = new Set<StoreName>(["reviews"]);
const KEEP_SNAPSHOTS = 5;

export const DEFAULT_SETTINGS: Settings = {
  installedAt: null, onboarded: false, audioChecked: false, persisted: null,
  lastBackupAt: null, backupSnoozedAt: null, micAsked: false, contentVersion: "",
};

export type Change = { put?: Partial<Record<StoreName, unknown[]>>; active?: ActiveSession | null; settings?: Settings };
export type SnapshotInfo = { id: string; at: string; reason: "migration" | "restore"; schemaVersion: number };
type Snapshot = SnapshotInfo & { data: RawProgress };

export interface Store {
  load(): Promise<Progress>;
  /** One transaction across every store. Rejects with nothing written if any part fails. After a "stuck" error the outcome is unknown: load again before the next change. */
  commit(change: Change): Promise<void>;
  /** Saves a snapshot, then replaces everything in one transaction, or changes nothing. */
  replaceAll(p: Progress): Promise<void>;
  /** Newest first. */
  snapshots(): Promise<SnapshotInfo[]>;
  snapshotData(id: string): Promise<RawProgress | null>;
  close(): void;
}

export type StoreErrorCode = "newer" | "migration" | "blocked" | "snapshot" | "stuck";
/** `message` is plain language and can be shown as it is. */
export class StoreError extends Error {
  constructor(readonly code: StoreErrorCode, message: string, options?: { cause?: unknown }) { super(message, options); this.name = "StoreError"; }
}

/** On iPhone a request can stay unanswered for good. Everything here runs one change at a time, so one of those would stop the whole app. */
const ANSWER_MS = 10_000;
/** Replacing everything writes thousands of rows. */
const REPLACE_MS = 60_000;
const STUCK = "Your iPhone's storage did not answer, so your last step may not be saved. Everything before it is safe. Try again. If it keeps happening, close Mimi completely and open it again.";
/** Gives up after `ms` of running time. It counts ten steps, so the time an iPhone froze the app in the background counts as one step at most. */
function inTime<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((ok, no) => {
    let steps = 0;
    const t = setInterval(() => { if (++steps >= 10) { clearInterval(t); no(new StoreError("stuck", STUCK)); } }, ms / 10);
    work.then((x) => { clearInterval(t); ok(x); }, (e: unknown) => { clearInterval(t); no(e); });
  });
}

/** Mimi can be open in two windows. An older window must not take back answers that the other one stored, so what is stored and what is new are joined. */
function bothTests(old: Assessment | undefined, now: Assessment): Assessment {
  if (!old) return now;
  // A test is started once. A window that did not know it and started its own must never replace the stored answers.
  if (old.startedAt !== now.startedAt || (old.finishedAt && !now.finishedAt)) return old;
  // An item that is finished on the disk keeps all of its answer. This window may have asked it again without knowing.
  const theirs = <T>(x: Record<string, T> | undefined) => Object.fromEntries(Object.entries(x ?? {}).filter(([k]) => k in old.results));
  const join = <T>(x: Record<string, T> | undefined, y: Record<string, T> | undefined): Record<string, T> => ({ ...x, ...y, ...theirs(x) });
  return { ...now, results: { ...now.results, ...old.results }, ...((old.choices || now.choices) && { choices: join(old.choices, now.choices) }), ...((old.typed || now.typed) && { typed: join(old.typed, now.typed) }) };
}

/* ───────── Opening ───────── */

/** The browser's version numbers start at 1 and our schemas may start at 0. */
const idbVersion = (schema: number) => schema + 1;

/** Version on disk, or 0 when there is no database. Creates and changes nothing. */
function storedVersion(name: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(name);
    let missing = false;
    r.onupgradeneeded = () => { missing = true; r.transaction!.abort(); };
    r.onsuccess = () => { const v = r.result.version; r.result.close(); resolve(v); };
    r.onerror = (e) => { e.preventDefault(); if (missing) resolve(0); else reject(r.error); };
  });
}

function createStores(db: IDBPDatabase) {
  for (const s of ALL_STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, s === "meta" ? undefined : { keyPath: "id" });
}

type AnyTx = IDBPTransaction<unknown, string[], IDBTransactionMode>;
async function readRaw(tx: AnyTx): Promise<RawProgress> {
  const names = Array.from(tx.objectStoreNames);
  const out: RawProgress = {};
  await Promise.all(names.map(async (s) => {
    if (s !== "meta") { out[s] = await tx.objectStore(s).getAll(); return; }
    [out.settings, out.active] = await Promise.all([tx.objectStore(s).get("settings"), tx.objectStore(s).get("active")]);
  }));
  return out;
}
/** Queues a full replacement. The caller awaits the transaction. */
function writeRaw(tx: AnyTx, raw: RawProgress, schema: number): Promise<unknown> {
  const jobs: Promise<unknown>[] = [];
  for (const s of Array.from(tx.objectStoreNames)) {
    const store = tx.objectStore(s) as unknown as { clear(): Promise<void>; add(v: unknown): Promise<unknown>; put(v: unknown, k?: string): Promise<unknown> };
    jobs.push(store.clear());
    if (s === "meta") jobs.push(store.put(raw.settings ?? null, "settings"), store.put(raw.active ?? null, "active"), store.put(schema, "schemaVersion"));
    else for (const row of (raw[s] as unknown[] | undefined) ?? []) jobs.push(store.add(row));
  }
  return Promise.all(jobs);
}

/** Runs `fn` in one read-write transaction. Any failure, even before the first write, cancels all of it. */
async function atomically(db: IDBPDatabase, stores: string[], fn: (tx: AnyTx) => Promise<unknown>, started?: (tx: AnyTx) => void): Promise<void> {
  const tx = db.transaction(stores, "readwrite", { durability: "strict" }) as unknown as AnyTx;
  started?.(tx);
  const done = tx.done.then(() => null, (e: unknown) => ({ e }));
  let failure: { e: unknown } | null = null;
  try { await fn(tx); } catch (e) { failure = { e }; try { tx.abort(); } catch { /* already cancelled */ } }
  const ended = await done;
  if (failure) throw failure.e;
  if (ended) throw ended.e ?? new Error("The change was cancelled.");
}

async function readWhole(name: string, version: number): Promise<RawProgress> {
  const db = await openDB(name, version);
  try { return await readRaw(db.transaction(Array.from(db.objectStoreNames), "readonly") as unknown as AnyTx); } finally { db.close(); }
}

/* ───────── Snapshots, kept in their own database ───────── */

let snapshotCount = 0;
const openSnapshots = (name: string) => openDB(`${name}-snapshots`, 1, { upgrade(db) { db.createObjectStore("snapshots", { keyPath: "id" }); } });
async function saveSnapshot(name: string, reason: SnapshotInfo["reason"], schemaVersion: number, data: RawProgress): Promise<Snapshot> {
  const at = new Date().toISOString();
  const snap: Snapshot = { id: `${at}-${String(++snapshotCount).padStart(6, "0")}-${crypto.randomUUID().slice(0, 8)}`, at, reason, schemaVersion, data };
  let db: IDBPDatabase | undefined;
  try {
    db = await openSnapshots(name);
    await atomically(db, ["snapshots"], async (tx) => {
      const s = tx.objectStore("snapshots") as unknown as { add(v: unknown): Promise<unknown>; getAllKeys(): Promise<IDBValidKey[]>; delete(k: IDBValidKey): Promise<void> };
      await s.add(snap);
      const keys = await s.getAllKeys();
      await Promise.all(keys.slice(0, -KEEP_SNAPSHOTS).map((k) => s.delete(k)));
    });
    return snap;
  } catch (cause) {
    throw new StoreError("snapshot", "A safety copy could not be saved, so nothing was changed. Check that your iPhone has free space, then try again.", { cause });
  } finally { db?.close(); }
}

/** After a failed migration the browser has already undone it. This proves that, and writes the snapshot back if it is not so. */
async function ensureRestored(name: string, version: number, snap: Snapshot) {
  const now = await storedVersion(name);
  if (now === version && canonicalJson(await readWhole(name, version)) === canonicalJson(snap.data)) return;
  // Opening an older version than the one on disk is refused by the browser, so this can never damage a newer database.
  const db = await openDB(name, version, {
    upgrade(d) { for (const s of Object.keys(snap.data)) if (s !== "settings" && s !== "active") d.createObjectStore(s, { keyPath: "id" }); d.createObjectStore("meta"); },
  });
  try { await atomically(db, Array.from(db.objectStoreNames), (tx) => writeRaw(tx, snap.data, snap.schemaVersion)); } finally { db.close(); }
}

/* ───────── The store ───────── */

/** iOS can drop the connection while the app is in the background. */
const connectionLost = (e: unknown) => e instanceof Error && (e.name === "InvalidStateError" || e.name === "UnknownError" || /connection .*(lost|clos)/i.test(e.message));

const by = <T>(key: (x: T) => string) => (a: T, b: T) => { const x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : 0; };

/** The second argument exists for tests of future schema changes and of storage that does not answer. */
export async function openStore(name = "mimi", options: SchemaOptions & { answerMs?: number } = {}): Promise<Store> {
  const schema = options.version ?? SCHEMA_VERSION, target = idbVersion(schema);
  const answerMs = options.answerMs ?? ANSWER_MS;
  let db: IDBPDatabase | null = null, writing: AnyTx | null = null;
  /** Goes up when a connection is given up, so one that opens too late is not used. */
  let era = 0;

  async function connect(): Promise<IDBPDatabase> {
    const found = await inTime(storedVersion(name), answerMs);
    if (found > target) throw new StoreError("newer", "Your progress was saved by a newer version of Mimi. It is safe and was not changed. Close Mimi and open it again to use the newer version.");
    let snap: Snapshot | null = null, failure: unknown, timer: ReturnType<typeof setTimeout> | undefined;
    if (found && found < target) snap = await saveSnapshot(name, "migration", found - 1, await readWhole(name, found));

    let opened: IDBPDatabase | null = null, gaveUp = false;
    const opening = openDB(name, target, {
      upgrade(d, old, _new, tx) {
        const t = tx as unknown as AnyTx;
        createStores(d);
        // An error here cancels the version change, which leaves the old database exactly as it was.
        const job = old
          ? readRaw(t).then((raw) => writeRaw(t, migrate(raw, old - 1, options), schema))
          : t.objectStore("meta").put!(schema, "schemaVersion");
        t.done.catch(() => {});
        job.catch((e: unknown) => { failure ??= e; try { t.abort(); } catch { /* already cancelled */ } });
      },
      blocking() { opened?.close(); if (db === opened) db = null; },
      terminated() { if (db === opened) db = null; },
    });
    const blocked = new Promise<never>((_, reject) => { timer = setTimeout(() => { gaveUp = true; reject(new StoreError("blocked", "Mimi is still open somewhere else. Close its other windows, then try again.")); }, 10_000); });
    void opening.then((d) => { if (gaveUp) d.close(); }, () => {});
    try { opened = await Promise.race([opening, blocked]); }
    catch (e) {
      if (!snap || gaveUp) throw e;
      await ensureRestored(name, found, snap);
      throw new StoreError("migration", "Your progress could not be moved to this version of Mimi. It was put back exactly as it was, and a safety copy was kept.", { cause: failure ?? e });
    } finally { clearTimeout(timer); }
    return opened;
  }
  async function connection(): Promise<IDBPDatabase> {
    if (db) return db;
    const mine = era, d = await connect();
    if (mine !== era) { d.close(); throw new StoreError("stuck", STUCK); }
    return (db = d);
  }
  /** Lets go of this connection. The next call opens a new one. */
  function drop() {
    // A write that is still waiting must not go through later, after the learner has tried again. One that is already being saved cannot be stopped.
    try { writing?.abort(); } catch { /* finished, or being saved */ }
    try { db?.close(); } catch { /* already gone */ }
    writing = null; db = null; era++;
  }
  const started = (tx: AnyTx) => { writing = tx; };

  /** Runs once more on a fresh connection when the first one was lost. Without an answer it gives up, because then nobody knows whether the change was saved. */
  async function run<T>(fn: (d: IDBPDatabase, retry: boolean) => Promise<T>, ms = answerMs): Promise<T> {
    const go = (retry: boolean) => inTime(connection().then((d) => fn(d, retry)), ms);
    try {
      try { return await go(false); }
      catch (e) { if (!connectionLost(e)) throw e; drop(); return await go(true); }
    } catch (e) { if (e instanceof StoreError && e.code === "stuck") drop(); throw e; }
  }
  await connection();

  return {
    load: () => run(async (d) => {
      const raw = await readRaw(d.transaction(ALL_STORES, "readonly") as unknown as AnyTx) as unknown as Progress;
      return {
        cards: raw.cards.sort(by((c) => c.id)),
        reviews: raw.reviews.sort(by((r) => `${r.at} ${r.id}`)),
        trials: raw.trials.sort(by((t) => `${t.at} ${t.id}`)),
        sessions: raw.sessions.sort(by((s) => `${s.startedAt} ${s.id}`)),
        assessments: raw.assessments.sort(by((a) => `${a.startedAt} ${a.id}`)),
        issues: raw.issues.sort(by((i) => `${i.at} ${i.id}`)),
        settings: { ...DEFAULT_SETTINGS, ...raw.settings },
        active: raw.active ?? null,
      };
    }),

    commit: (change) => run(async (d, retry) => {
      const puts = Object.entries(change.put ?? {}).filter(([, rows]) => rows?.length) as [StoreName, { id: string }[]][];
      const stores: string[] = puts.map(([s]) => s);
      const meta = change.active !== undefined || change.settings !== undefined;
      if (meta) stores.push("meta");
      if (!stores.length) return;
      const added = puts.find(([s]) => APPEND_ONLY.has(s));
      if (retry && added) {
        // The connection may have dropped after the write went through. All of it is there, or none of it.
        const row = await d.get(added[0], added[1][0].id);
        if (row && canonicalJson(row) === canonicalJson(added[1][0])) return;
      }
      await atomically(d, stores, (tx) => {
        const jobs: Promise<unknown>[] = [];
        // A value that cannot be stored throws at once, so requests already queued need a handler of their own.
        const queue = (p: Promise<unknown>) => { p.catch(() => {}); jobs.push(p); };
        for (const [s, rows] of puts) for (const row of rows) if (s === "assessments") queue(tx.objectStore(s).get(row.id).then((old: unknown) => tx.objectStore(s).put!(bothTests(old as Assessment | undefined, row as Assessment)))); else queue(APPEND_ONLY.has(s) ? tx.objectStore(s).add!(row) : tx.objectStore(s).put!(row));
        if (change.active !== undefined) queue(tx.objectStore("meta").put!(change.active, "active"));
        if (change.settings !== undefined) queue(tx.objectStore("meta").put!(change.settings, "settings"));
        return Promise.all(jobs);
      }, started);
    }),

    replaceAll: async (p) => {
      const before = await run((d) => readRaw(d.transaction(ALL_STORES, "readonly") as unknown as AnyTx));
      await inTime(saveSnapshot(name, "restore", schema, before), REPLACE_MS);
      await run((d) => atomically(d, ALL_STORES, async (tx) => writeRaw(tx, p, schema), started), REPLACE_MS);
    },

    async snapshots() {
      const s = await openSnapshots(name);
      try { return ((await s.getAll("snapshots")) as Snapshot[]).reverse().map(({ data: _data, ...info }) => info); } finally { s.close(); }
    },
    async snapshotData(id) {
      const s = await openSnapshots(name);
      try { return ((await s.get("snapshots", id)) as Snapshot | undefined)?.data ?? null; } finally { s.close(); }
    },
    close() { db?.close(); db = null; },
  };
}

/* ───────── Content updates ───────── */

/**
 * Brings stored progress in line with the installed course. Nothing is ever deleted: cards of a removed entry are suspended,
 * and return if the entry does, unless the learner has an open report on the card. Returns a change to commit, or null.
 */
export function reconcile(progress: Progress, course: Pick<Course, "contentVersion" | "entries">): Change | null {
  const entries = new Set(course.entries.map((e) => e.id));
  const reported = new Set(progress.issues.filter((i) => !i.resolved && i.cardId).map((i) => i.cardId!));
  const cards: Card[] = [];
  for (const c of progress.cards) {
    const suspended = !entries.has(c.entryId) || reported.has(c.id);
    if (suspended !== c.suspended) cards.push({ ...c, suspended });
  }
  const moved = progress.settings.contentVersion !== course.contentVersion;
  if (!cards.length && !moved) return null;
  return { ...(cards.length ? { put: { cards } } : {}), ...(moved ? { settings: { ...progress.settings, contentVersion: course.contentVersion } } : {}) };
}
