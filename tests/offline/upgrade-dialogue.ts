/**
 * A phone in the middle of the day 0 test New dialogue, on the version that is online now, gets this build with brighter voices in it. Every answer must stay.
 * Usage: npx tsx tests/offline/upgrade-dialogue.ts <folder with the old site> [new dist]. The old site is the content of the gh-pages branch.
 */
import { createHash } from "node:crypto";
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
const audio = (dir: string, i: number): string => JSON.parse(readFileSync(join(dir, "audio-manifest.json"), "utf8")).items[`line/ta/${i}`].file;
const course = loadCourse(), a = course.tests.a, done = (id: Assessment["id"], order: string[]): Assessment => ({ id, startedAt: "2027-01-10T18:00:00Z", finishedAt: "2027-01-10T18:30:00Z", day: "2027-01-10", order, results: Object.fromEntries(order.map((k) => [k, true])) });
// Two listens and ten questions are over, seven of them right.
const begun = done("base-dialogue", a.questions.map((_, i) => String(i)));
const open: Assessment = { ...begun, finishedAt: null, choices: { listens: 2, ...Object.fromEntries(a.questions.map((q, i) => [i, i < 7 ? q.answer : (q.answer + 1) % q.options.length])) }, results: Object.fromEntries(a.questions.map((_, i) => [String(i), i < 7])) };
const { testPlan } = await import("../../src/lib/pairs.ts");
const r = await openWith("upgrade-dialogue", emptyProgress({ assessments: [done("base-paper", []), done("base-audio", course.entries.map((e) => e.id)), done("base-pairs", testPlan(course, 1)), open] }), { at: "2027-01-10T19:00:00" });
const test = async () => (await stored(r.page)).assessments.find((a) => a.id === "base-dialogue")!;
/** The version whose service worker serves the page: once it has taken over, only its store is left. */
const running = () => r.page.evaluate(async () => (navigator.serviceWorker.controller ? (await caches.keys()).flatMap((k) => /\b[0-9a-f]{12}\b/.exec(k)?.[0] ?? []) : []));
/** The sounds the app itself asked for, with the hash of what it got. This test fetches none, so nothing here can come from it. */
const sum = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
let asked: { file: string; hash: Promise<string> }[] = []; r.context.on("response", (q) => { const file = /a\/[0-9a-f]{16}\.mp3/.exec(q.url())?.[0]; if (file) asked.push({ file, hash: q.body().then(sum, (e) => `no body: ${e}`) }); });
/** Waits until the line has played to its end, or says that it failed. */
const played = async () => { const end = r.page.getByRole("button", { name: "Replay", exact: true }), failed = r.page.getByText("The sound could not be played."); await end.or(failed).first().waitFor({ timeout: 40_000 }); return !(await failed.isVisible()) && end.isVisible(); };
/** Types line `n` (from 1) and goes on. */
const type = async (n: number) => {
  await r.page.getByText(`${n} of ${a.lines.length}`).waitFor(); 
  // "Replay" stands there only after the sound played to its end. "I can’t tell" would also be open after a sound that failed.
  ok(await played(), `Line ${n} did not play`);
  await r.page.getByRole("textbox").fill(a.lines[n - 1]!.kana); await press(r.page, "Check"); equal(await verdict(r.page), true, `Line ${n} is marked right`); await press(r.page, "Next line");
};
try {
  await r.page.getByRole("button", { name: /^(Start|Resume|Next)/ }).first().click(); await press(r.page, "Start");
  for (let n = 1; n <= 3; n++) await type(n);
  await r.page.getByText(`4 of ${a.lines.length}`).waitFor(); const old = await test();
  equal([Object.keys(old.typed ?? {}).length, old.choices!.listens, Object.values(old.results).filter(Boolean).length], [3, 2, 7], "The old version has three typed lines, two listens and the ten answers");
  equal(await running(), [version(from)], "The old version is running");
  console.log("ok 1 the old version holds the questions and three typed lines of New dialogue");
  put(to);
  const waiting = () => r.page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting);
  await r.reopen(); for (let t = 0; !(await waiting()); t++) { ok(t < 180, "The new version was not downloaded"); await r.page.waitForTimeout(500); }
  await r.context.setOffline(true);
  // The switch happens between two launches. On a busy computer it can take one more.
  for (let i = 0; i < 4; i++) { await r.reopen(); await r.page.waitForTimeout(1500); if (!(await waiting())) break; }
  ok(!(await waiting()), "The new version took over"); await r.reopen();
  equal(await running(), [version(to)], "The new version is running"); asked = [];
  await press(r.page, /^Resume/); await press(r.page, "Resume at line 4");
  equal(await test(), old, "Nothing changed in the test");
  console.log("ok 2 the new version opens offline at line 4 with every answer as it was");
  await type(4); await r.page.getByText(`5 of ${a.lines.length}`).waitFor(); const now = await test();
  equal([Object.keys(now.typed!).length, Object.fromEntries(Object.entries(now.typed!).filter(([k]) => k in old.typed!)), now.choices, now.results], [4, old.typed, old.choices, old.results], "Line 4 is added to the old answers");
  const file = audio(to, 3), was = audio(from, 3), heard = await Promise.all(asked.map(async (q) => ({ file: q.file, hash: await q.hash }))), got = heard.map((q) => q.file);
  ok(got.includes(file), `The app asked for ${got.join(", ")}, not for ${file}`); if (file !== was) ok(!got.includes(was), "The old sound was asked for");
  for (const q of heard) equal(q.hash, sum(readFileSync(join(to, q.file))), `What the app got for ${q.file} is this build's sound`);
  const ofNew = new Set(readdirSync(join(to, "a"))); ok(got.every((f) => ofNew.has(f.slice(2))), "Every sound the app asked for belongs to the new version");
  console.log(`   the sound of line 4 is ${file === was ? "the same" : "another"} in the new version`);
  console.log("ok 3 line 4 is heard and typed offline in the new version and stored beside the old answers");
  equal(r.errors, [], "Page errors");
  // The check itself: with the sound of line 6 gone from the phone, it must say that nothing played.
  const gone = audio(to, 5); equal(await r.page.evaluate(async (f) => { let n = 0; for (const k of await caches.keys()) { const c = await caches.open(k); for (const q of await c.keys()) if (q.url.endsWith(f)) { await c.delete(q); n++; } } return n; }, gone) > 0, true, "The sound of line 6 was stored");
  await r.reopen(); await press(r.page, /^Resume/); await press(r.page, "Resume at line 5"); await type(5); await r.page.getByText(`6 of ${a.lines.length}`).waitFor();
  equal(await played(), false, "A missing sound is noticed");
  console.log("ok 4 with its sound taken away, line 6 is reported as not played"); console.log("PASS 4 steps");
} catch (e) { await failure(r, e); } finally { await close(r); rmSync(www, { recursive: true }); }
