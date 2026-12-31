/**
 * A phone in the middle of the day 0 sound pair test, on the version that is online now, gets this build with new pair voices. Every answer must stay.
 * Usage: npx tsx tests/offline/upgrade-pairs.ts <folder with the old site> [new dist]. The old site is the content of the gh-pages branch.
 */
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Assessment } from "../../src/types.ts";

const from = resolve(process.argv[2]!), to = resolve(process.argv[3] ?? "dist"), www = mkdtempSync(join(tmpdir(), "mimi-upgrade-"));
const put = (dir: string) => { for (const f of readdirSync(www)) rmSync(join(www, f), { recursive: true }); cpSync(dir, www, { recursive: true, filter: (f) => !f.endsWith(".git") }); };
const version = (dir: string) => /\b[0-9a-f]{12}\b/.exec(readFileSync(join(dir, "sw.js"), "utf8"))![0];
put(from);
process.env.E2E_DIST = www;
const { loadCourse } = await import("../e2e/progress.ts"), { emptyProgress } = await import("../lib/fixtures.ts"), { openWith, press, stored, verdict } = await import("../e2e/learner.ts"), h = await import("../e2e/harness.ts");
const { close, equal, failure } = h, ok: (cond: unknown, message: string) => void = h.ok;

console.log(`old ${version(from)}, new ${version(to)}`);
ok(version(from) !== version(to), "The two builds are the same");
const audio = (dir: string, key: string): string => JSON.parse(readFileSync(join(dir, "audio-manifest.json"), "utf8")).items[`pair/${key}/held`].file;
const course = loadCourse(), done = (id: Assessment["id"], order: string[]): Assessment => ({ id, startedAt: "2027-01-10T18:00:00Z", finishedAt: "2027-01-10T18:30:00Z", day: "2027-01-10", order, results: Object.fromEntries(order.map((k) => [k, true])) });
const r = await openWith("upgrade-pairs", emptyProgress({ assessments: [done("base-paper", []), done("base-audio", course.entries.map((e) => e.id))] }), { at: "2027-01-10T19:00:00" });
const test = async () => (await stored(r.page)).assessments.find((a) => a.id === "base-pairs")!;
const trials = async () => (await stored(r.page)).trials;
/** The version whose service worker serves the page: once it has taken over, only its store is left. */
const running = () => r.page.evaluate(async () => (navigator.serviceWorker.controller ? (await caches.keys()).flatMap((k) => /\b[0-9a-f]{12}\b/.exec(k)?.[0] ?? []) : []));
let asked: string[] = []; r.page.on("request", (q) => { const f = /a\/[0-9a-f]{16}\.mp3/.exec(q.url())?.[0]; if (f) asked.push(f); });
const answer = async (n: number) => {
  await r.page.getByText(`${n} of 160`).waitFor();
  const choice = r.page.locator(".choice").first();
  await r.page.waitForFunction(() => document.querySelector('.choice[aria-disabled="false"]'));
  await choice.click(); return verdict(r.page);
};
try {
  await r.page.getByRole("button", { name: /^(Start|Resume|Next)/ }).first().click(); await r.page.getByRole("heading", { name: "Sound pairs" }).waitFor();
  await press(r.page, "Start");
  for (let i = 1; i <= 9; i++) await answer(i);
  await r.page.getByText("10 of 160").waitFor(); const old = await test();
  const tried = await trials(); equal([Object.keys(old.results).length, tried.length], [9, 9], "The old version has nine answers");
  equal(await running(), [version(from)], "The old version is running");
  ok(old.order[8]!.startsWith("long-3/b/"), "Trial 9 is ビール, as on the owner's phone");
  console.log("ok 1 the old version holds nine answers of the pair test");
  put(to);
  const waiting = () => r.page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting);
  await r.reopen(); for (let t = 0; !(await waiting()); t++) { ok(t < 180, "The new version was not downloaded"); await r.page.waitForTimeout(500); }
  await r.context.setOffline(true);
  // The switch happens between two launches. On a busy computer it can take one more.
  for (let i = 0; i < 4; i++) { await r.reopen(); await r.page.waitForTimeout(1500); if (!(await waiting())) break; }
  ok(!(await waiting()), "The new version took over"); await r.reopen();
  equal(await running(), [version(to)], "The new version is running"); asked = [];
  await press(r.page, /^Resume/); await press(r.page, /^Resume at/);
  equal([await test(), await trials()], [old, tried], "Nothing changed in the pair test");
  console.log("ok 2 the new version opens offline at trial 10 with the nine answers as they were");
  const key = old.order[9]!; equal(await answer(10), key.split("/")[1] === "a", "The answer is marked");
  await r.page.getByText("11 of 160").waitFor(); const now = await test();
  equal([Object.keys(now.results).length, now.order, Object.fromEntries(Object.entries(now.results).filter(([k]) => k !== key))], [10, old.order, old.results], "Trial 10 is added to the old answers");
  equal((await trials()).slice(0, 9), tried, "The nine stored trials are as they were");
  // Which file was played, and that its bytes are the ones its name promises.
  const file = audio(to, key), was = audio(from, key), bytes = await r.page.evaluate(async (f) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", await (await fetch(f)).arrayBuffer()))].map((b) => b.toString(16).padStart(2, "0")).join(""), file);
  ok(asked.includes(file), `Trial 10 played ${asked.join(", ")}, not ${file}`); if (file !== was) ok(!asked.includes(was), "The old sound was asked for");
  equal(bytes.slice(0, 16), file.slice(2, 18), "The sound is the new one");
  console.log(`   trial 10 played ${file}${file === was ? ", which is the same in both versions" : `, before it was ${was}`}`);
  console.log("ok 3 trial 10 plays offline with the new version's sound and is stored beside the old answers");
  equal(r.errors, [], "Page errors"); console.log("PASS 3 steps");
} catch (e) { await failure(r, e); } finally { await close(r); rmSync(www, { recursive: true }); }
