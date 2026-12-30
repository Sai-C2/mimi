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
const { loadCourse } = await import("../e2e/progress.ts"), { emptyProgress } = await import("../lib/fixtures.ts"), { openWith, pickMeaning, press, stored, verdict } = await import("../e2e/learner.ts"), h = await import("../e2e/harness.ts");
const { close, equal, failure } = h, ok: (cond: unknown, message: string) => void = h.ok;

console.log(`old ${version(from)}, new ${version(to)}`);
ok(version(from) !== version(to), "The two builds are the same");
const paper: Assessment = { id: "base-paper", startedAt: "2027-01-10T18:00:00Z", finishedAt: "2027-01-10T18:30:00Z", day: "2027-01-10", order: [], results: {} };
const course = loadCourse(), r = await openWith("upgrade-test", emptyProgress({ assessments: [paper] }), { at: "2027-01-10T19:00:00" });
const check = async () => (await stored(r.page)).assessments.find((a) => a.id === "base-audio")!;
try {
  await r.page.getByRole("button", { name: /^(Start|Resume|Next)/ }).first().click(); await r.page.getByRole("heading", { name: "Word check" }).waitFor();
  await press(r.page, "Start");
  await r.page.getByText("1 of 100").waitFor(); const start = await check(), typing = await r.page.getByRole("textbox").count() > 0;
  /** Builds before 28 December 2026 asked the learner to mark the meaning. */ let marks = true;
  for (let i = 0; i < 5; i++) {
    await r.page.getByText(`${i + 1} of 100`).waitFor();
    const word = course.entries.find((e) => e.id === start.order[i])!;
    // Builds before 62b039335580 had no typing in the word check.
    if (typing) { await r.page.getByRole("button", { name: "I can’t tell", disabled: false }).waitFor(); await r.page.getByRole("textbox").fill(word.readings[0]!); await press(r.page, /^(Continue|Check)$/); }
    if (typing && !i) { await r.page.locator(".meanings").or(r.page.getByRole("button", { name: "Reveal" })).first().waitFor(); marks = !(await r.page.locator(".meanings").count()); }
    if (!marks) { await pickMeaning(r.page, word, !i); await press(r.page, "Next word"); continue; }
    if (!typing && i % 2) await press(r.page, "I don't know it"); else { await press(r.page, "Reveal"); await r.page.waitForTimeout(500); await press(r.page, i ? "Missed" : "Got it"); }
  }
  await r.page.getByText("6 of 100").waitFor(); const old = await check();
  equal([Object.keys(old.results).length, Object.keys(old.typed ?? {}).length], [5, typing ? 5 : 0], "The old version has five answers, typed where it asks for typing");
  console.log(`ok 1 the old version holds five ${typing ? "typed" : "untyped"} answers of the word check`);
  put(to);
  const waiting = () => r.page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting);
  await r.reopen(); for (let t = 0; !(await waiting()); t++) { ok(t < 180, "The new version was not downloaded"); await r.page.waitForTimeout(500); }
  await r.context.setOffline(true);
  // The switch happens between two launches. On a busy computer it can take one more.
  for (let i = 0; i < 4; i++) { await r.reopen(); await r.page.waitForTimeout(1500); if (!(await waiting())) break; }
  ok(!(await waiting()), "The new version took over"); await r.reopen();
  await press(r.page, /^Resume/); await press(r.page, "Resume at word 6");
  equal(await check(), old, "Nothing changed in the word check");
  console.log("ok 2 the new version opens offline at word 6 with the five answers as they were");
  const id = old.order[5]!, word = (JSON.parse(readFileSync(join(to, "course.json"), "utf8")) as typeof course).entries.find((e) => e.id === id)!; // the new wording: 奥さん and 兄 changed
  await r.page.getByRole("button", { name: "I can’t tell", disabled: false }).waitFor(); await r.page.getByRole("textbox").fill(word.readings[0]!); await press(r.page, "Check");
  await pickMeaning(r.page, word); equal(await verdict(r.page), true, "The meaning is marked"); await press(r.page, "Next word"); await r.page.getByText("7 of 100").waitFor();
  const now = await check();
  equal([now.results, now.typed, now.order], [{ ...old.results, [id]: true }, { ...old.typed, [id]: word.readings[0] }, old.order], "Word 6 is added to the old answers");
  console.log("ok 3 word 6 is typed, marked and stored beside the old answers");
  equal(r.errors, [], "Page errors"); console.log("PASS 3 steps");
} catch (e) { await failure(r, e); } finally { await close(r); rmSync(www, { recursive: true }); }
