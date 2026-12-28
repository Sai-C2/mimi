/**
 * A phone with the version that is online now, real progress and an open session gets this build.
 * Usage: npx tsx tests/offline/upgrade.ts <folder with the old site> [new dist]. The old site is the content of the gh-pages branch.
 */
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const from = resolve(process.argv[2]!), to = resolve(process.argv[3] ?? "dist"), www = mkdtempSync(join(tmpdir(), "mimi-upgrade-"));
const put = (dir: string) => { for (const f of readdirSync(www)) rmSync(join(www, f), { recursive: true }); cpSync(dir, www, { recursive: true, filter: (f) => !f.endsWith(".git") }); };
const version = (dir: string) => /\b[0-9a-f]{12}\b/.exec(readFileSync(join(dir, "sw.js"), "utf8"))![0];
put(from);
process.env.E2E_DIST = www;
const { loadCourse, played } = await import("../e2e/progress.ts"), { openWith, pickMeaning, press, stored, study } = await import("../e2e/learner.ts"), h = await import("../e2e/harness.ts");
const { close, equal, failure, noAnswer } = h, ok: (cond: unknown, message: string) => void = h.ok;

console.log(`old ${version(from)}, new ${version(to)}`);
ok(version(from) !== version(to), "The two builds are the same");
const course = loadCourse(), p = await played(course, ["2027-01-11T20:00:00", "2027-01-12T21:00:00", "2027-01-14T20:30:00"], { grade: (id) => (Number(id.slice(1)) % 3 ? "good" : "again") });
const r = await openWith("upgrade", p, { at: "2027-01-15T19:00:00" });
try {
  await press(r.page, "Start session"); await r.page.locator(".where").waitFor(); await r.page.waitForTimeout(500);
  const old = await stored(r.page), keep = (d: typeof old) => ({ cards: d.cards, reviews: d.reviews, sessions: d.sessions, trials: d.trials, assessments: d.assessments, block: d.active!.block, reviewsLeft: d.active!.reviews, fresh: d.active!.fresh });
  ok(old.reviews.length > 5 && old.active, "There is progress and an open session");
  console.log(`ok 1 the old version holds ${old.cards.length} cards, ${old.reviews.length} reviews and an open session`);
  put(to);
  const waiting = () => r.page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting);
  await r.reopen(); for (let t = 0; !(await waiting()); t++) { ok(t < 180, "The new version was not downloaded"); await r.page.waitForTimeout(500); }
  console.log("ok 2 the new version is downloaded and waits");
  await r.context.setOffline(true);
  // The switch happens between two launches. On a busy computer it can take one more.
  for (let i = 0; i < 4; i++) { await r.reopen(); await r.page.waitForTimeout(1500); if (!(await waiting())) break; }
  ok(!(await waiting()), "The new version took over"); await r.reopen();
  await press(r.page, "Resume session"); await r.page.locator(".where").waitFor();
  equal(keep(await stored(r.page)), keep(old), "Nothing changed in the stored progress");
  console.log("ok 3 the new version runs offline with every card, review and the open session as before");
  await study(r, course, { at: async (w) => (/Listen · /.test(w) ? "stop" : undefined) });
  await r.page.getByRole("button", { name: "I can’t tell", disabled: false }).waitFor(); await noAnswer(r.page, "typing card");
  const card = await stored(r.page), a = card.active!, id = a.block === "reviews" ? a.reviews[a.reviewPos]! : a.fresh[a.freshPos]!, word = course.entries.find((e) => id.startsWith(`${e.id}:`))!;
  await r.page.getByRole("textbox").fill(word.readings[0]!); await press(r.page, "Check"); await pickMeaning(r.page, word); await press(r.page, "Continue"); await r.page.waitForTimeout(500);
  const last = (await stored(r.page)).reviews.find((x) => x.cardId === id && x.sessionId === a.id)!;
  equal([last.grade, last.typed], ["good", word.readings[0]], "The first typed answer is stored");
  console.log("ok 4 a listening card in the open session is typed, graded and stored");
  equal(r.errors, [], "Page errors"); console.log("PASS 4 steps");
} catch (e) { await failure(r, e); } finally { await close(r); rmSync(www, { recursive: true }); }
