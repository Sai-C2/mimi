/**
 * A phone in the middle of the day 0 word check, on the version that is online now, gets this build. Every answer must stay.
 * Usage: npx tsx tests/offline/upgrade-test.ts <folder with the old site> [new dist]. The old site is the content of the gh-pages branch.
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
const { loadCourse } = await import("../e2e/progress.ts"), { emptyProgress } = await import("../lib/fixtures.ts"), { openWith, press, stored } = await import("../e2e/learner.ts"), h = await import("../e2e/harness.ts");
const { close, equal, failure } = h, ok: (cond: unknown, message: string) => void = h.ok;

console.log(`old ${version(from)}, new ${version(to)}`);
ok(version(from) !== version(to), "The two builds are the same");
const paper: Assessment = { id: "base-paper", startedAt: "2027-01-10T18:00:00Z", finishedAt: "2027-01-10T18:30:00Z", day: "2027-01-10", order: [], results: {} };
const course = loadCourse(), r = await openWith("upgrade-test", emptyProgress({ assessments: [paper] }), { at: "2027-01-10T19:00:00" });
const check = async () => (await stored(r.page)).assessments.find((a) => a.id === "base-audio")!;
try {
  await r.page.getByRole("button", { name: /^(Start|Resume|Next)/ }).first().click(); await r.page.getByRole("heading", { name: "Word check" }).waitFor();
  await press(r.page, "Start");
  for (let i = 0; i < 5; i++) {
    await r.page.getByText(`${i + 1} of 100`).waitFor();
    if (i % 2) await press(r.page, "I don't know it"); else { await press(r.page, "Reveal"); await r.page.waitForTimeout(500); await press(r.page, i ? "Missed" : "Got it"); }
  }
  await r.page.getByText("6 of 100").waitFor(); const old = await check();
  equal([Object.keys(old.results).length, old.typed], [5, undefined], "The old version has five answers and no typing");
  console.log("ok 1 the old version holds five answers of the word check");
  put(to);
  await r.reopen(); await r.page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting, null, { timeout: 90_000 });
  await r.context.setOffline(true); await r.reopen(); await r.page.waitForTimeout(1500); await r.reopen();
  await press(r.page, /^Resume/); await press(r.page, "Resume at word 6");
  equal(await check(), old, "Nothing changed in the word check");
  console.log("ok 2 the new version opens offline at word 6 with the five answers as they were");
  const id = old.order[5]!, word = course.entries.find((e) => e.id === id)!;
  await r.page.getByRole("button", { name: "I can’t tell", disabled: false }).waitFor(); await r.page.getByRole("textbox").fill(word.readings[0]!); await press(r.page, "Continue");
  await press(r.page, "Reveal"); await r.page.waitForTimeout(500); await press(r.page, "Got it"); await r.page.getByText("7 of 100").waitFor();
  const now = await check();
  equal([now.results, now.typed, now.order], [{ ...old.results, [id]: true }, { [id]: word.readings[0] }, old.order], "Word 6 is added to the old answers");
  console.log("ok 3 word 6 is typed and stored beside the old answers");
  equal(r.errors, [], "Page errors"); console.log("PASS 3 steps");
} catch (e) { await failure(r, e); } finally { await close(r); rmSync(www, { recursive: true }); }
