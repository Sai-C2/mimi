/**
 * Offline and interrupted-update test in real Chrome (spec section 8, "Interrupted update", and the desktop half of "Offline").
 *   node tests/offline/update.mjs                 tiny fixture site with the real platform modules
 *   node tests/offline/update.mjs --dist dist     a finished build of the app
 * "Force close" is a full browser exit and relaunch on the same profile. "Offline" means the server is really gone.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { build } from "vite";
import { buildServiceWorker } from "../../tools/build/service-worker.ts";

const here = dirname(fileURLToPath(import.meta.url));
const at = process.argv.indexOf("--dist"), dist = at > 0 ? resolve(process.argv[at + 1] ?? "dist") : null;
const tmp = mkdtempSync(join(tmpdir(), "mimi-offline-")), profile = join(tmp, "profile");
/** Sits under a sub-path, like a GitHub Pages project site. */
const BASE = "/mimi/", NEW_FILES = 24;

/* ───────── Two versions of the site ───────── */
const noise = (seed, size) => { const parts = []; for (let i = 0; i * 32 < size; i++) parts.push(createHash("sha256").update(`${seed}:${i}`).digest()); return Buffer.concat(parts).subarray(0, size); };
function tone() {
  const n = 8000, b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(8000 * Math.sin((i * 440 * 2 * Math.PI) / 16000)), 44 + i * 2);
  return b;
}
function addFile(dir, bytes) { const name = `a/${createHash("sha256").update(bytes).digest("hex").slice(0, 16)}.mp3`; mkdirSync(join(dir, "a"), { recursive: true }); writeFileSync(join(dir, name), bytes); return name; }
async function site(release) {
  const dir = join(tmp, release);
  if (dist) cpSync(dist, dir, { recursive: true });
  else {
    await build({ configFile: false, envDir: false, logLevel: "warn", root: join(here, "fixture"), base: "./", publicDir: false, define: { __RELEASE__: JSON.stringify(release) }, build: { outDir: dir, emptyOutDir: true, target: "es2022" } });
    const file = addFile(dir, tone());
    writeFileSync(join(dir, "audio-manifest.json"), JSON.stringify({ engine: "test", items: { tone: { file } } }));
    for (let i = 0; i < 40; i++) addFile(dir, noise(`shared-${i}`, 20_000));
  }
  if (release === "v2") for (let i = 0; i < NEW_FILES; i++) addFile(dir, noise(`new-${i}`, 20_000));
  const index = join(dir, "index.html"), html = readFileSync(index, "utf8");
  assert.ok(html.includes("</head>"));
  writeFileSync(index, html.replace("</head>", `<meta name="test-release" content="${release}"></head>`));
  return { dir, ...(await buildServiceWorker(dir)) };
}

/* ───────── A server that can fail on purpose ───────── */
const server = { root: "", log: [], cutAfter: Infinity, corrupt: null, hang: false, http: null, port: 0 };
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
async function up(v, { cutAfter = Infinity, corrupt = null, hang = false } = {}) {
  if (server.http) await down();
  Object.assign(server, { root: v.dir, log: [], cutAfter, corrupt, hang });
  server.http = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname).slice(BASE.length) || "index.html", file = join(server.root, path);
    if (!existsSync(file)) { res.writeHead(404).end(); return; }
    const bytes = readFileSync(file);
    if (path !== "sw.js") {
      server.log.push(path);
      if (server.log.length > server.cutAfter) {
        if (server.hang) return;
        // The first cut file breaks off in the middle, the rest never answer.
        if (server.log.length > server.cutAfter + 1) { req.socket.destroy(); return; }
        res.writeHead(200, { "Content-Length": bytes.length }); res.write(bytes.subarray(0, bytes.length >> 1), () => req.socket.destroy()); return;
      }
      if (path === server.corrupt) bytes[bytes.length >> 1] ^= 0xff;
    }
    // The same short caching as GitHub Pages.
    res.writeHead(200, { "Content-Type": types[extname(path)] ?? "audio/mpeg", "Content-Length": bytes.length, "Cache-Control": path === "sw.js" ? "no-cache" : "max-age=600" }).end(bytes);
  });
  await new Promise((ok) => server.http.listen(server.port, "127.0.0.1", ok));
  server.port = server.http.address().port;
}
async function down() { const h = server.http; server.http = null; if (h) { h.closeAllConnections(); await new Promise((ok) => h.close(ok)); } }

/* ───────── A phone-like app launch ───────── */
let context = null;
async function launch() {
  if (context) await context.close();
  context = await chromium.launchPersistentContext(profile, {
    executablePath: "/usr/bin/google-chrome", headless: true, viewport: { width: 390, height: 844 }, permissions: ["microphone"],
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
  // Only this test pretends to be a Home Screen launch. The app has no switch for it.
  await context.addInitScript(() => Object.defineProperty(Navigator.prototype, "standalone", { get: () => true }));
  const page = context.pages()[0] ?? (await context.newPage());
  page.on("pageerror", (e) => console.log("  page error:", e.message));
  await page.goto(`http://127.0.0.1:${server.port}${BASE}`);
  return page;
}
const release = (p) => p.evaluate(() => document.querySelector('meta[name="test-release"]')?.content);
const worker = (p) => p.evaluate(async () => {
  const reg = await navigator.serviceWorker.getRegistration();
  const ask = (w) => new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = (e) => ok(e.data); w.postMessage({ mimi: "status" }, [c.port2]); });
  return { active: reg?.active ? await ask(reg.active) : null, waiting: reg?.waiting ? await ask(reg.waiting) : null, installing: !!reg?.installing, controlled: !!navigator.serviceWorker.controller };
});
const cached = (p, v) => p.evaluate(async (name) => ((await caches.has(name)) ? (await (await caches.open(name)).keys()).length : 0), `mimi-${v.version}`);
const cacheNames = (p) => p.evaluate(() => caches.keys());
async function until(what, fn, ms = 60_000) {
  const end = Date.now() + ms;
  for (;;) { const r = await fn().catch(() => null); if (r) return r; if (Date.now() > end) throw new Error(`Timed out: ${what}`); await new Promise((ok) => setTimeout(ok, 150)); }
}
const reported = (p) => p.evaluate(() => JSON.parse(document.getElementById("state").textContent));
const complete = (p, v) => until(`${v.version} active and complete`, async () => { const w = await worker(p); return w.active?.version === v.version && w.active.done === v.files.length && w.controlled; });

/* ───────── The learner's data ───────── */
/** Written straight to the database, so the same steps work for the fixture and the app. */
const plant = (p) => p.evaluate(async () => {
  const db = await new Promise((ok, no) => { const r = indexedDB.open("mimi"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = db.transaction(["trials", "issues"], "readwrite");
  tx.objectStore("trials").put({ id: "test-trial", at: "2026-12-21T09:20:00.000Z", contrast: "long", pairId: "long-1", voice: "f1", side: "b", correct: true, heldOut: false, ms: 1800, task: "test" });
  tx.objectStore("issues").put({ id: "test-issue", at: "2026-12-21T09:25:00.000Z", ref: "test", label: "予約", note: "kept across updates", resolved: false });
  await new Promise((ok, no) => { tx.oncomplete = ok; tx.onabort = () => no(tx.error); });
  db.close();
});
const dump = (p) => p.evaluate(async () => {
  const db = await new Promise((ok, no) => { const r = indexedDB.open("mimi"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const out = {}, tx = db.transaction([...db.objectStoreNames]);
  await Promise.all([...db.objectStoreNames].filter((s) => s !== "meta").map((s) => new Promise((ok) => { const r = tx.objectStore(s).getAll(); r.onsuccess = () => { out[s] = r.result; ok(); }; })));
  db.close();
  return out;
});
/** Reads every file of a version through the worker and checks its hash. */
const allFiles = (p, v) => p.evaluate(async (files) => {
  const bad = [];
  for (const [path, sha] of files) {
    const r = await fetch(encodeURI(path)).catch(() => null), h = r?.ok && [...new Uint8Array(await crypto.subtle.digest("SHA-256", await r.arrayBuffer()))].map((x) => x.toString(16).padStart(2, "0")).join("");
    if (h !== sha) bad.push(path);
  }
  return bad;
}, v.files);

/* ───────── The test ───────── */
let steps = 0;
const step = async (name, fn) => { const t = Date.now(); await fn(); steps++; console.log(`ok ${steps} ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); };

try {
  console.log(dist ? `Site: ${dist}` : "Site: fixture");
  const v1 = await site("v1"), v2 = await site("v2");
  assert.notEqual(v1.version, v2.version);
  const fresh = v2.files.filter(([p, h]) => !v1.files.some((f) => f[0] === p && f[1] === h)).map((f) => f[0]);
  console.log(`v1 ${v1.version} ${v1.files.length} files, v2 ${v2.version} ${v2.files.length} files, ${fresh.length} changed`);
  let page, before;

  if (!dist) await step("a first download that breaks off reports an error and does not claim to be ready", async () => {
    await up(v1, { cutAfter: 25 });
    page = await launch();
    const s = await until("error", async () => { const x = await reported(page); return x.status === "error" && x; });
    assert.match(s.error, /connection was lost/);
    assert.ok(s.done > 0 && s.done < s.total, JSON.stringify(s));
    assert.equal((await worker(page)).active, null);
  });

  if (!dist) await step("retry carries on from the files that arrived", async () => {
    const kept = await cached(page, v1);
    assert.ok(kept > 10, `${kept} kept`);
    Object.assign(server, { cutAfter: Infinity, log: [] });
    await page.evaluate(() => globalThis.fixture.offline.retry());
    await complete(page, v1);
    assert.equal(server.log.length, v1.files.length - kept);
    const s = await until("ready", async () => { const x = await reported(page); return x.status === "ready" && x; });
    assert.deepEqual([s.done, s.total, s.version, s.updateReady, s.error], [v1.files.length, v1.files.length, v1.version, false, undefined]);
  });
  else await step("the first download completes and controls the page", async () => { await up(v1); page = await launch(); await complete(page, v1); });

  await step("v1 opens with the server gone, every file intact, with progress", async () => {
    if (!dist) await page.evaluate(async () => { (await globalThis.fixture.openStore()).close(); });
    await plant(page);
    before = await dump(page);
    await down();
    page = await launch();
    assert.equal(await release(page), "v1");
    assert.deepEqual(await allFiles(page, v1), []);
    assert.deepEqual(await dump(page), before);
    const r = await page.evaluate(async (f) => { const x = await fetch(encodeURI(f[0]), { headers: { Range: "bytes=2-5" } }); return [x.status, x.headers.get("content-range"), (await x.arrayBuffer()).byteLength]; }, v1.files[0]);
    assert.deepEqual(r, [206, `bytes 2-5/${v1.files[0][2]}`, 4]);
  });

  if (!dist) await step("audio plays offline, and a recording plays back", async () => {
    await page.click("#play");
    await until("sound ended", () => page.evaluate(() => document.body.dataset.played === "ended"));
    const r = await page.evaluate(async () => {
      const { recorder, audio } = globalThis.fixture, started = await recorder.start();
      await new Promise((ok) => setTimeout(ok, 700));
      const blob = await recorder.stop();
      return [started, blob.size > 0, await audio.playBlob(blob, "mine"), recorder.state()];
    });
    assert.deepEqual(r, ["recording", true, "ended", "idle"]);
  });

  if (!dist) await step("a damaged stored sound is fetched again, and back online Mimi asks for an update by itself", async () => {
    const file = JSON.parse(readFileSync(join(v1.dir, "audio-manifest.json"), "utf8")).items.tone.file, name = `mimi-${v1.version}`;
    const damage = () => page.evaluate(async ([name, file]) => { await (await caches.open(name)).put(new URL(file, location.href).href, new Response("damaged")); }, [name, file]);
    const played = async () => { await page.click("#play"); return until("an answer", () => page.evaluate(() => document.body.dataset.played)); };
    await page.reload(); await damage();
    assert.equal(await page.evaluate(() => globalThis.fixture.checkForUpdate()), "failed"); // the site is gone, the phone is not offline
    assert.equal(await played(), "error");
    await up(v1);
    assert.equal(await played(), "ended");
    await page.reload(); await damage();
    assert.equal(await played(), "ended");
    assert.deepEqual(await allFiles(page, v1), []);
    assert.equal(await page.evaluate(() => globalThis.fixture.checkForUpdate()), "newest");
    await down(); await page.evaluate(() => globalThis.fixture.checkForUpdate());
    await up(v2, { cutAfter: 0 });
    await page.evaluate(() => { dispatchEvent(new Event("online")); });
    await until("the update was tried", async () => server.log.length > 0);
    await until("and given up", async () => { const w = await worker(page); return !w.installing && !w.waiting; });
    await down();
  });

  const failsWith = (name, how, message) => step(name, async () => {
    await up(v2, how);
    page = await launch();
    // The failed worker is thrown away and nothing waits to take over.
    await until("update tried", async () => server.log.some((f) => fresh.includes(f)));
    await until("update given up", async () => { const w = await worker(page); return !w.installing && !w.waiting; });
    const partial = await cached(page, v2);
    assert.ok(partial > 0 && partial < v2.files.length, `${partial} of ${v2.files.length}`);
    assert.equal(await release(page), "v1");
    const w = await worker(page);
    assert.deepEqual([w.active.version, w.active.done], [v1.version, v1.files.length]);
    if (!dist) { const s = await until("notice", async () => { const x = await reported(page); return x.error && x; }); assert.deepEqual([s.status, s.updateReady], ["ready", false]); assert.match(s.error, message); }
    await down();
    page = await launch();
    assert.equal(await release(page), "v1");
    assert.deepEqual(await allFiles(page, v1), []);
    assert.deepEqual(await dump(page), before);
    console.log(`  kept ${partial} of ${v2.files.length} files of the unfinished version`);
  });
  await failsWith("an update cut off halfway leaves v1 working offline with progress intact", { cutAfter: NEW_FILES >> 1 }, /still works offline/);
  await step("closing the app in the middle of an update leaves v1 working offline with progress intact", async () => {
    const had = await cached(page, v2);
    await up(v2, { cutAfter: 5, hang: true });
    page = await launch();
    await until("still downloading", async () => server.log.length > 5 && (await worker(page)).installing);
    await context.close(); context = null;
    await down();
    page = await launch();
    assert.equal(await release(page), "v1");
    assert.equal((await worker(page)).waiting, null);
    assert.ok((await cached(page, v2)) >= had);
    assert.deepEqual(await allFiles(page, v1), []);
    assert.deepEqual(await dump(page), before);
  });
  // The last new file: the cut-off download cannot have stored it already.
  await failsWith("an update with a damaged file leaves v1 working offline with progress intact", { corrupt: fresh.filter((f) => f.startsWith("a/")).at(-1) }, /still works offline/);

  await step("the finished update waits, and v1 keeps running even after a reload", async () => {
    const had = await cached(page, v2);
    await up(v2);
    page = await launch();
    await until("v2 waiting", async () => (await worker(page)).waiting?.version === v2.version);
    const asked = server.log.filter((f) => f !== "index.html");
    assert.ok(asked.length <= v2.files.length - had, `asked again for ${asked.length}, ${v2.files.length - had} were missing`);
    if (!dist) { const s = await until("updateReady", async () => { const x = await reported(page); return x.updateReady && x; }); assert.deepEqual([s.status, s.version], ["ready", v1.version]); }
    await page.reload();
    assert.equal(await release(page), "v1");
    assert.equal((await worker(page)).active.version, v1.version);
    // Both workers have just been asked for their status. Neither may remove the other's files.
    await page.waitForTimeout(400);
    assert.deepEqual([await cached(page, v1) >= v1.files.length, await cached(page, v2) >= v2.files.length], [true, true]);
  });

  await step("the next launch, offline, runs v2 with progress intact and removes v1", async () => {
    await down();
    page = await launch();
    assert.equal(await release(page), "v2");
    await complete(page, v2);
    assert.deepEqual(await allFiles(page, v2), []);
    assert.deepEqual(await dump(page), before);
    assert.deepEqual(await until("old cache removed", async () => { const n = await cacheNames(page); return n.length === 1 && n; }), [`mimi-${v2.version}`]);
  });

  await step("an old version is also removed when the phone starts a waiting worker without telling it, and a newer one never is", async () => {
    // WebKit can load a waiting worker as the active one without an activate event. The caches and the note then look like this.
    const own = `mimi-${v2.version}`, old = `mimi-${v1.version}`, newer = "mimi-newer-partial";
    const plantCaches = () => page.evaluate(async ([own, old, newer]) => {
      for (const n of [old, newer]) await (await caches.open(n)).put(new URL("index.html", location.href).href, new Response("x"));
      await (await caches.open(own)).put(new URL("?older", (await navigator.serviceWorker.getRegistration()).scope).href, Response.json([old]));
    }, [own, old, newer]);
    await plantCaches();
    // Incomplete: nothing may be deleted, because the old files are still worth copying.
    const gone = await page.evaluate(async (own) => { const c = await caches.open(own), k = (await c.keys()).find((r) => r.url.includes("/a/")); const r = await c.match(k); globalThis.__put = () => c.put(k, r); await c.delete(k); return k.url; }, own);
    await worker(page); await page.waitForTimeout(400);
    assert.deepEqual((await cacheNames(page)).sort(), [own, old, newer].sort(), `kept while ${gone} is missing`);
    await page.evaluate(() => globalThis.__put());
    await worker(page);
    assert.deepEqual(await until("old cache removed after a status question", async () => { const n = await cacheNames(page); return !n.includes(old) && n.sort(); }), [own, newer].sort());
    // Asked again with the list used up: an old version that is released again keeps its download.
    await page.evaluate(async (old) => { await caches.open(old); }, old); await worker(page); await page.waitForTimeout(400);
    assert.ok((await cacheNames(page)).includes(old));
    await page.evaluate(async (names) => { for (const n of names) await caches.delete(n); }, [old, newer]);
    assert.equal((await worker(page)).active.done, v2.files.length);
  });

  await step("files removed by the phone are noticed at launch and downloaded again", async () => {
    await page.evaluate(async (name) => { const c = await caches.open(name); for (const k of (await c.keys()).filter((r) => r.url.includes("/a/")).slice(0, 5)) await c.delete(k); }, `mimi-${v2.version}`);
    assert.equal((await worker(page)).active.done, v2.files.length - 5);
    if (!dist) { page = await launch(); const s = await until("error while offline", async () => { const x = await reported(page); return x.status === "error" && x; }); assert.equal(s.done, v2.files.length - 5); }
    await up(v2);
    page = await launch();
    await complete(page, v2);
    assert.equal(new Set(server.log).size, 5);
    if (!dist) await until("ready", async () => (await reported(page)).status === "ready");
    assert.deepEqual(await dump(page), before);
  });

  if (!dist) await step("losing every offline file is told apart from a first launch, and a retry frees requests that hang", async () => {
    await page.evaluate(async () => { for (const k of await caches.keys()) await caches.delete(k); await (await navigator.serviceWorker.getRegistration()).unregister(); });
    await up(v2, { cutAfter: 8, hang: true });
    page = await launch();
    const s = await until("message", async () => { const x = await reported(page); return x.done > 0 && x; });
    assert.equal(s.status, "downloading"); assert.match(s.error, /offline files are missing or damaged/);
    assert.deepEqual(await dump(page), before);
    // The requests hang without an answer. "Try again" gives them up at once instead of after a minute.
    await page.waitForTimeout(1500);
    assert.ok((await reported(page)).done < v2.files.length);
    Object.assign(server, { cutAfter: Infinity, hang: false });
    await page.evaluate(() => globalThis.fixture.offline.retry());
    const t = Date.now(); await complete(page, v2); assert.ok(Date.now() - t < 20_000, `took ${Date.now() - t} ms`);
    await up(v2);
    page = await launch();
    await complete(page, v2);
    await until("ready", async () => { const x = await reported(page); return x.status === "ready" && !x.error; });
  });

  if (!dist) await step("a failed schema change in real IndexedDB leaves the old data, and a good one keeps a snapshot", async () => {
    const r = await page.evaluate(async () => {
      const { openStore } = globalThis.fixture, name = "migration-test";
      const old = () => new Promise((ok, no) => { const q = indexedDB.open(name, 1); q.onupgradeneeded = () => { for (const s of ["cards", "reviews", "trials", "sessions"]) q.result.createObjectStore(s, { keyPath: "id" }); q.result.createObjectStore("meta"); q.transaction.objectStore("trials").put({ id: "t", at: "x", old: 1 }); }; q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
      const rows = (db) => new Promise((ok) => { const q = db.transaction("trials").objectStore("trials").getAll(); q.onsuccess = () => ok(q.result); });
      (await old()).close();
      const code = await openStore(name, { version: 1, migrations: { 0: (o) => ({ ...o, trials: [{ id: "a" }, { id: "a" }] }) } }).then(() => "opened", (e) => e.code);
      const db = await old(), kept = await rows(db); db.close();
      const s = await openStore(name, { version: 1, migrations: { 0: (o) => ({ ...o, trials: o.trials.map((t) => ({ id: t.id, at: t.at, moved: t.old })) }) } });
      const out = { code, kept, moved: (await s.load()).trials, snapshots: (await s.snapshots()).length };
      s.close();
      return out;
    });
    assert.deepEqual(r, { code: "migration", kept: [{ id: "t", at: "x", old: 1 }], moved: [{ id: "t", at: "x", moved: 1 }], snapshots: 2 });
  });

  console.log(`PASS ${steps} steps`);
} catch (e) {
  console.error("FAIL", e);
  process.exitCode = 1;
} finally {
  await context?.close().catch(() => {});
  await down();
  rmSync(tmp, { recursive: true, force: true });
}
