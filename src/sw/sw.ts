import type { Problem, SiteBuild, SiteFile, SwRequest, SwStatus } from "./protocol.ts";
import { ranged } from "./range.ts";

/*
 * One cache per version. A new version is downloaded beside the running one, every file is checked against its sha256,
 * and only then does the install succeed. It takes over on the next launch, because nothing here calls skipWaiting.
 * A failed install keeps what it has, so the next try only fetches the rest.
 */
declare const self: ServiceWorkerGlobalScope & { __MIMI_BUILD__: SiteBuild };

const { version, files } = self.__MIMI_BUILD__;
const PREFIX = "mimi-", CACHE = PREFIX + version, PARALLEL = 6, TRIES = 3, FETCH_MS = 60_000;
const scope = new URL(self.registration.scope);
const byPath = new Map(files.map((f) => [f[0], f]));
const bytesTotal = files.reduce((n, f) => n + f[2], 0);
const keyOf = (path: string) => new URL(encodeURI(path), scope).href;

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json", webmanifest: "application/manifest+json",
  svg: "image/svg+xml", png: "image/png", ico: "image/x-icon", mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", txt: "text/plain; charset=utf-8", md: "text/plain; charset=utf-8", woff2: "font/woff2",
};

/** Written into a cache once its version is complete: the caches that were there before it, so all of them are older. */
const OLDER = new URL("?older", scope).href;

class FillError extends Error { constructor(readonly problem: Problem, path: string) { super(`${problem}: ${path}`); } }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function matches(bytes: ArrayBuffer, sha256: string) {
  if (!bytes.byteLength && sha256 !== "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855") return false;
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return h.reduce((s, x) => s + x.toString(16).padStart(2, "0"), "") === sha256;
}
/** Built from verified bytes, so a redirect or an odd header from the host can never reach the app. */
const response = (path: string, bytes: ArrayBuffer) => new Response(bytes, {
  headers: { "Content-Type": TYPES[path.slice(path.lastIndexOf(".") + 1).toLowerCase()] ?? "application/octet-stream", "Content-Length": String(bytes.byteLength), "Accept-Ranges": "bytes" },
});

/* ───────── Status ───────── */
let task: SwStatus["task"] = null, problem: Problem | null = null, done = 0, bytesDone = 0, lastPost = 0;
const status = (): SwStatus => ({ mimi: "status", version, done, total: files.length, bytesDone, bytesTotal, task, problem });
/** While idle, counts what is really in the cache. */
async function checked(): Promise<SwStatus> {
  if (!task) {
    const have = await present();
    const got = files.filter((f) => have.has(keyOf(f[0])));
    if (!task) { done = got.length; bytesDone = got.reduce((n, f) => n + f[2], 0); }
  }
  return status();
}
async function present(): Promise<Set<string>> {
  if (!(await caches.has(CACHE))) return new Set();
  return new Set((await (await caches.open(CACHE)).keys()).map((r) => r.url));
}
let later: ReturnType<typeof setTimeout> | undefined;
async function tell(force = false) {
  const now = Date.now();
  // News that comes too soon is sent a little later, so the last count is never an old one.
  if (!force && now - lastPost < 200) { later ??= setTimeout(() => { later = undefined; if (task) void tell(true); }, 200); return; }
  lastPost = now;
  const s = status();
  for (const c of await self.clients.matchAll({ includeUncontrolled: true, type: "window" })) c.postMessage(s);
}

/* ───────── Filling the cache ───────── */
const transfers = new Set<AbortController>();
async function download([path, sha256]: SiteFile, last = TRIES, first = 0): Promise<ArrayBuffer> {
  let why: Problem = "network";
  for (let n = first; n < last; n++) {
    if (n > first) await sleep(800 * n);
    const url = new URL(keyOf(path));
    // A second try goes around any stale or damaged copy held by the browser or the host.
    if (n) url.searchParams.set("v", sha256.slice(0, 12));
    try {
      const stop = new AbortController(), t = setTimeout(() => stop.abort(), FETCH_MS);
      transfers.add(stop);
      try {
        const r = await fetch(url, { cache: n ? "reload" : "no-cache", credentials: "same-origin", signal: stop.signal });
        if (!r.ok) { why = "network"; continue; }
        const bytes = await r.arrayBuffer();
        if (await matches(bytes, sha256)) return bytes;
        why = "corrupt";
      } finally { clearTimeout(t); transfers.delete(stop); }
    } catch { why = "network"; }
  }
  throw new FillError(why, path);
}

let filling: Promise<void> | null = null;
/** Brings the cache to completeness: keep what is verified, copy unchanged files from other versions, download the rest. */
const fill = (as: NonNullable<SwStatus["task"]>) => (filling ??= run(as).finally(() => { filling = null; }));
async function run(as: NonNullable<SwStatus["task"]>) {
  task = as; problem = null; done = bytesDone = 0;
  try {
    const cache = await caches.open(CACHE);
    const before = (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== CACHE), others = await Promise.all(before.map((k) => caches.open(k)));
    const queue = [...files];
    let stop = false, failure: FillError | null = null;
    const saved = async (from: Cache, f: SiteFile) => {
      const bytes = await (await from.match(keyOf(f[0])))?.arrayBuffer();
      return bytes && (await matches(bytes, f[1])) ? bytes : null;
    };
    const one = async (f: SiteFile) => {
      if (!(await saved(cache, f))) {
        let bytes: ArrayBuffer | null = null;
        for (const o of others) if ((bytes ??= await saved(o, f))) break;
        bytes ??= await download(f);
        try { await cache.put(keyOf(f[0]), response(f[0], bytes)); } catch { throw new FillError("space", f[0]); }
      }
      done++; bytesDone += f[2];
      await tell();
    };
    await Promise.all(Array.from({ length: PARALLEL }, async () => {
      for (let f = queue.shift(); f && !stop; f = queue.shift()) {
        try { await one(f); } catch (e) {
          failure ??= e instanceof FillError ? e : new FillError("space", f[0]);
          // One damaged file should not hold up the others. Without a connection or space there is no point going on.
          if (failure.problem !== "corrupt" || !(e instanceof FillError) || e.problem !== "corrupt") stop = true;
        }
      }
    }));
    if (failure) throw failure;
    // Everything was written. Make sure it is all still there.
    const have = await present();
    const lost = files.find((f) => !have.has(keyOf(f[0])));
    if (lost) throw new FillError("space", lost[0]);
    // During a repair another cache may belong to a newer version, so only an install writes this.
    if (as !== "repair") await cache.put(OLDER, Response.json(before)).catch(() => {});
  } catch (e) {
    problem = e instanceof FillError ? e.problem : "space";
    await tell(true);
    throw e;
  } finally { if (!problem) await tell(true); task = null; }
}

/* ───────── Life cycle ───────── */
/**
 * Removes older versions once this one runs and is complete. Runs on activation and after every status question,
 * because WebKit can start a waiting worker as the active one without an activate event.
 */
async function sweep() {
  const { installing, waiting } = self.registration;
  if (installing || waiting || !(await caches.has(CACHE))) return;
  const have = await present();
  if (!files.every((f) => have.has(keyOf(f[0])))) return;
  const cache = await caches.open(CACHE), older = (await (await cache.match(OLDER))?.json().catch(() => null)) as string[] | null | undefined;
  if (!older?.length) return;
  for (const k of older) if (k !== CACHE) await caches.delete(k);
  // An old version can be released again. Its new cache must not be on this list.
  await cache.put(OLDER, Response.json([]));
}
self.addEventListener("install", (e) => { e.waitUntil(fill(self.registration.active ? "update" : "install")); });

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    // Matters on the first install only. After an update every page already belongs to this version.
    await self.clients.claim();
    await sweep();
  })());
});

self.addEventListener("message", (e) => {
  const ask = e.data as SwRequest | null, port = e.ports[0];
  if (ask?.mimi === "retry") { for (const t of transfers) t.abort(); return; }
  if (!port || (ask?.mimi !== "status" && ask?.mimi !== "repair")) return;
  e.waitUntil((async () => {
    if (ask.mimi === "repair") await fill("repair").catch(() => {});
    port.postMessage(await checked());
    await sweep();
  })());
});

/* ───────── Serving ───────── */
self.addEventListener("fetch", (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  let path: string;
  try { path = decodeURI(url.pathname.slice(scope.pathname.length)) || "index.html"; } catch { return; }
  if (!byPath.has(path)) { if (request.mode !== "navigate") return; path = "index.html"; }
  e.respondWith(serve(byPath.get(path)!, request));
});

async function serve(f: SiteFile, request: Request): Promise<Response> {
  const cache = await caches.open(CACHE), hit = await cache.match(keyOf(f[0]));
  if (hit) return ranged(request, hit);
  // The phone removed this file. Get the same one again, and never a different version of it.
  try {
    // A damaged answer is asked for again at once, around every copy on the way. Somebody may be waiting for this sound.
    const bytes = await download(f, 1).catch((e: unknown) => { if ((e as FillError).problem !== "corrupt") throw e; return download(f, 2, 1); }), fresh = response(f[0], bytes);
    await cache.put(keyOf(f[0]), fresh.clone()).catch(() => {});
    return ranged(request, fresh);
  } catch {
    // The page itself may be newer online. Opening that beats not opening at all.
    if (request.mode === "navigate") { const r = await fetch(request).catch(() => null); if (r) return r; }
    return new Response("This file is not stored on this device.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}
