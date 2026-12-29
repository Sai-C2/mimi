/** Behaviour checks for the study session against the fixture gallery. Start `npx vite --port 5181` first, then: node dev/session.check.mjs */
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const BASE = process.env.BASE ?? "http://localhost:5181/dev/session.html";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--autoplay-policy=no-user-gesture-required"] });
const course = await (await fetch(new URL("../course.json", BASE))).json();
let failed = 0;
/** Four at a time. Lines are printed as tests finish. */
const running = new Set();
async function test(...a) { while (running.size >= 4) await Promise.race(running); const t = run(...a).finally(() => running.delete(t)); running.add(t); }
async function run(name, state, fn, qs = "") {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const p = await ctx.newPage(), errors = [];
  p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) errors.push(m.text()); });
  try {
    await p.goto(`${BASE}?s=${state}${qs}`); await p.waitForSelector(".screen");
    await fn(p); assert.deepEqual(errors, []); console.log("✓", name);
  } catch (e) { failed++; console.error("✗", name, "\n ", e.message); }
  await ctx.close();
}
const events = (p, k) => p.evaluate((k) => window.__events.filter((e) => e[0] === k), k);
const mode = (p, m) => p.evaluate((m) => { window.__audio.mode = m; }, m);
const btn = (p, name) => p.getByRole("button", { name, exact: typeof name === "string" }).first();
const play = async (p) => { await p.locator("button.play").first().click(); await p.waitForTimeout(150); };
/** Everything in the document: text, attributes, field values and the accessibility tree. */
const all = async (p) => (await p.evaluate(() => { const o = [document.title]; for (const e of document.getElementById("app").querySelectorAll("*")) { for (const a of e.attributes) o.push(a.value); if ("value" in e) o.push(e.value); } o.push(document.getElementById("app").textContent); return o.join("\n"); })) + (await p.locator("body").ariaSnapshot());
/** ー alone is a key of the keyboard and always there. */
const JA = /[\u3040-\u30fb\u30fd-\u30ff\u3400-\u9fff]/;
const pick = async (p, meaning, clickCount = 1) => p.locator(".meanings .choice").filter({ has: p.getByText(meaning, { exact: true }) }).first().click({ clickCount });
const yoyaku = course.entries.find((e) => e.written === "予約"), d5 = course.dialogues.find((d) => d.id === "d5");
async function hidden(p, words) { const t = await all(p); assert.ok(!JA.test(t), `Japanese before the answer: ${t.match(JA)}`); for (const w of words) assert.ok(!t.toLowerCase().includes(w.toLowerCase()), `“${w}” is on the page`); }

await test("ear: nothing leaks before, while or after playing", "ear", async (p) => {
  const secret = [yoyaku.meaning, "reservation", "yoyaku", yoyaku.example.en, yoyaku.id];
  await hidden(p, secret); await mode(p, "hold"); await play(p); await hidden(p, secret);
  assert.equal(await btn(p, "I can’t tell").getAttribute("aria-disabled"), "true"); await btn(p, "I can’t tell").click({ force: true }); await hidden(p, secret);
  await p.evaluate(() => window.__audio.end()); await p.waitForTimeout(60); await hidden(p, secret);
});
await test("ear: time runs from the first playback end, replays are counted, focus moves to the meaning", "ear", async (p) => {
  await play(p); await play(p); await play(p); await p.waitForTimeout(500);
  await p.getByRole("textbox").pressSequentially("yoyakku"); await btn(p, "Check").click(); assert.equal((await events(p, "grade")).length, 0, "typing grades nothing");
  assert.deepEqual(await p.locator(".mora.extra").allTextContents(), ["っ"]); assert.ok(!(await all(p)).includes("予約")); assert.equal(await p.locator(".meanings [data-tone]").count(), 0);
  await pick(p, yoyaku.meaning, 2); assert.equal(await p.evaluate(() => document.activeElement.textContent), yoyaku.meaning, "focus is on the meaning");
  await btn(p, "Continue").click(); await p.waitForTimeout(100);
  const g = await events(p, "grade"); assert.equal(g.length, 1, "a double tap is one answer"); const [, id, grade, info] = g[0];
  assert.deepEqual([id, grade, info.replays, info.typed], [`${yoyaku.id}:ear`, "good", 2, "よやっく"]); assert.ok(info.ms > 700 && info.ms < 4000, `ms ${info.ms}`);
});
await test("ear: audio error offers retry and a skip without a grade", "ear", async (p) => {
  await mode(p, "fail"); await play(p); assert.equal(await p.locator(".trouble").count(), 1); await hidden(p, [yoyaku.meaning]);
  await btn(p, /without a grade/).click(); assert.equal((await events(p, "grade")).length, 0); assert.equal((await events(p, "event")).filter((e) => e[1].e === "cardGone").length, 1);
});
await test("ear, once more: no grade is written", "ear-reask", async (p) => { await play(p); await btn(p, "I can’t tell").click(); await btn(p, "I don't know").click(); await btn(p, "Continue").click(); assert.equal((await events(p, "grade")).length, 0); assert.equal((await events(p, "event")).filter((e) => e[1].e === "reasked").length, 1); });
await test("eye: romaji turns into kana, only the first answer is graded, meaning comes after", "eye", async (p) => {
  const f = p.getByRole("textbox"); const a = await f.evaluate((e) => [e.getAttribute("autocorrect"), e.getAttribute("autocapitalize"), e.getAttribute("autocomplete"), e.getAttribute("spellcheck")]); assert.deepEqual(a, ["off", "none", "off", "false"]);
  let t = await all(p); assert.ok(!t.includes("よやく") && !t.includes("reservation"));
  await f.pressSequentially("yoyakku"); assert.equal(await f.inputValue(), "よやっく"); await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  assert.deepEqual(await p.locator(".mora.extra").allTextContents(), ["っ"]); assert.equal(await f.inputValue(), ""); assert.ok(await f.evaluate((e) => e === document.activeElement));
  await f.pressSequentially("yoyaku"); await btn(p, "Check again").click(); await p.getByRole("heading", { name: yoyaku.meaning }).waitFor();
  const g = await events(p, "grade"); assert.equal(g.length, 1); assert.deepEqual([g[0][2], g[0][3].typed, g[0][4]], ["again", "よやっく", false]);
  await btn(p, "Continue").click(); assert.equal((await events(p, "next")).length, 1);
});
await test("keyboard: two thumbs at once, no zoom, holding delete repeats, VoiceOver's click works", "eye", async (p) => {
  const cdp = await p.context().newCDPSession(p), field = p.locator(".field"), key = (name) => p.locator(".keys").getByRole("button", { name, exact: true });
  const at = async (name, id = 0) => { const b = await key(name).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, id }; }, touch = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  await p.waitForTimeout(300); const y = await at("y", 0), o = await at("o", 1), del = await at("Delete");
  await touch("touchStart", [y]); await touch("touchStart", [y, o]); await touch("touchEnd", []); assert.equal(await field.inputValue(), "よ"); assert.equal(await p.evaluate(() => visualViewport.scale), 1);
  await p.waitForTimeout(700); assert.equal(await field.inputValue(), "よ", "the click after a touch adds nothing");
  for (const k of "yaku") { const a = await at(k); await touch("touchStart", [a]); await touch("touchEnd", []); } assert.equal(await field.inputValue(), "よやく");
  await touch("touchStart", [del]); await p.waitForTimeout(800); await touch("touchEnd", []); assert.equal(await field.inputValue(), "");
  await p.waitForTimeout(700); await key("k").evaluate((e) => e.click()); assert.equal(await field.inputValue(), "k");
});
await test("eye: composition is left alone, kanji gets a hint and no grade", "eye", async (p) => {
  const cdp = await p.context().newCDPSession(p), f = p.getByRole("textbox"); await f.focus();
  await cdp.send("Input.imeSetComposition", { text: "yoya", selectionStart: 4, selectionEnd: 4 }); assert.equal(await f.inputValue(), "yoya", "untouched while composing");
  await cdp.send("Input.insertText", { text: "よやく" }); assert.equal(await f.inputValue(), "よやく");
  await f.fill("予約"); await btn(p, "Check").click(); assert.match(await p.locator(".field-hint").textContent(), /kana, not kanji/); assert.equal((await events(p, "grade")).length, 0);
});
await test("say: the model stays hidden until the attempt", "say", async (p) => {
  await hidden(p, [(yoyaku.say ?? yoyaku.example).en]); await btn(p, "I’ve said it").click(); await p.waitForTimeout(100);
  assert.ok(!(await all(p)).includes("予約") && !(await all(p)).includes("よやく")); await btn(p, "I don't know").click(); await p.locator('.talk[data-right="false"]').waitFor(); await p.waitForTimeout(100);
  assert.ok((await all(p)).includes("しました")); assert.equal((await events(p, "grade"))[0][2], "again"); assert.ok((await p.evaluate(() => window.__audio.ids)).length === 1);
});
await test("say: a blocked microphone never blocks the card", "say", async (p) => { await btn(p, /^Record/).click(); assert.match(await p.locator(".note.warn").textContent(), /microphone is blocked/); await btn(p, "I’ve said it").click(); await p.getByRole("textbox").pressSequentially("yoyaku"); await btn(p, "Check").click(); await btn(p, "Continue").click(); assert.equal((await events(p, "grade"))[0][2], "good"); assert.equal((await events(p, "grade")).length, 1); }, "&mic=denied");
await test("dialogue A: no text through both listens, then questions, kana, follow, kanji", "listen1", async (p) => {
  const secret = [d5.title, ...d5.lines.map((l) => l.en)];
  await hidden(p, secret); await play(p); await hidden(p, secret); await p.waitForFunction(() => /Listen 2 of 2/.test(document.querySelector(".where").textContent)); await hidden(p, secret);
  await play(p); await hidden(p, secret); await p.locator('.btn-primary:not([aria-disabled="true"])').click();
  for (const q of d5.questions) { await p.getByRole("heading", { name: q.q }).waitFor(); await p.locator(".choice").nth(q.answer).click(); await p.locator(".screen-foot .btn").click(); }
  await btn(p, "Listen again with the text").waitFor(); assert.ok(!/[\u3400-\u9fff]/.test(await p.locator(".script").textContent()), "no kanji in the kana step");
  await btn(p, "Listen again with the text").click(); await p.locator('.turn[data-on="true"]').first().waitFor(); await p.locator(".btn", { hasText: "Show kanji and notes" }).and(p.locator(':not([aria-disabled="true"])')).click();
  await p.locator(".script ruby").first().waitFor(); await p.locator(".word").first().focus(); await p.keyboard.press("Enter"); await p.waitForFunction(() => document.activeElement?.getAttribute("role") === "dialog"); await p.keyboard.press("Escape"); await p.getByRole("dialog").waitFor({ state: "detached" });
});
await test("dictation: nothing leaks before submitting", "dictation", async (p) => { await play(p); await hidden(p, d5.lines.map((l) => l.en)); });
await test("pairs: neutral until answered, trial recorded once, resumes at its place", "pairs", async (p) => {
  assert.match(await p.locator(".where").textContent(), /12 of 40/); await mode(p, "hold"); await play(p); await p.locator(".choice").first().click({ force: true }); assert.equal((await events(p, "trial")).length, 0, "no answer before the sound has ended");
  assert.equal(await p.locator("[data-tone]").count(), 0); await p.evaluate(() => { window.__audio.mode = "auto"; window.__audio.end(); }); await p.waitForTimeout(80);
  await p.locator(".choice").first().dblclick(); const t = await events(p, "trial"); assert.equal(t.length, 1); assert.equal(t[0][1].heldOut, false); assert.notEqual(t[0][1].voice, "held");
  await btn(p, "Next").click(); await p.waitForFunction(() => /13 of 40/.test(document.querySelector(".where").textContent));
});
await test("clock: real time while visible, capped after a sleep", "ear", async (p) => {
  await p.waitForTimeout(3300); const ms = (await events(p, "event")).filter((e) => e[1].e === "tick").map((e) => e[1].ms), sum = ms.reduce((a, b) => a + b, 0);
  assert.ok(sum > 2700 && sum < 3700, `ticks ${ms}`);
  await p.evaluate(() => { const t = performance.now() + 9000; while (performance.now() < t); }); await p.waitForTimeout(300);
  const max = Math.max(...(await events(p, "event")).filter((e) => e[1].e === "tick").map((e) => e[1].ms)); assert.ok(max <= 5000, `longest tick ${max}`);
});
await test("report: card id and note, focus returns", "ear", async (p) => {
  await play(p); await btn(p, "I can’t tell").click(); await btn(p, "I don't know").click(); await btn(p, "This looks wrong").click(); await p.getByRole("dialog").getByRole("textbox").fill("Odd pitch"); await btn(p, "Report and move on").click();
  const r = await events(p, "report"); assert.equal(r.length, 1); assert.equal(r[0][3], "Odd pitch"); assert.equal(r[0][4], `${yoyaku.id}:ear`); await p.getByRole("dialog").waitFor({ state: "detached" });
});
await test("eye: an answer that could not be stored shows nothing and can be sent again", "eye", async (p) => {
  const f = p.getByRole("textbox"); await p.evaluate(() => { window.__storage = "full"; });
  await f.pressSequentially("yoyakku"); await btn(p, "Check").click(); await p.waitForTimeout(250);
  assert.equal(await p.locator(".mora").count(), 0, "no correction"); assert.equal(await f.inputValue(), "よやっく", "the answer is still in the field");
  let t = await all(p); assert.ok(!t.includes("よやく") && !t.includes("reservation"), "nothing given away");
  await p.evaluate(() => { window.__storage = ""; }); await btn(p, "Check").click(); await p.locator(".mora.extra").waitFor();
  const g = await events(p, "grade"); assert.deepEqual([g.at(-1)[2], g.at(-1)[3].typed], ["again", "よやっく"]);
});
/** Opens the report sheet of an answered item, sends it and returns the stored reference. */
async function reported(p) { await btn(p, "This looks wrong").click(); await p.getByRole("dialog").getByRole("button").last().click(); await p.getByRole("dialog").waitFor({ state: "detached" }); const r = await events(p, "report"); assert.equal(r.length, 1); assert.equal(r[0][4] ?? null, null, "no card to suspend"); return r[0][1]; }
for (const [state, ref] of [["pairs", /^pair\/[a-z-]+-\d+$/], ["questions", /^question\/d\d+\/\d+$/], ["gaps", /^gap\/d\d+\/\d+$/]]) await test(`report: ${state} can be reported after the answer, not before`, state, async (p) => {
  await p.locator(".choice").first().waitFor(); if (state === "pairs") await play(p);
  assert.equal(await p.getByRole("button", { name: "This looks wrong" }).count(), 0, "not before the answer");
  await p.waitForFunction(() => !document.querySelector('.choice[aria-disabled="true"]')); const top = () => p.locator(".choice").first().evaluate((e) => Math.round(e.getBoundingClientRect().top)), was = await top();
  await p.locator(".choice").first().click(); await btn(p, "This looks wrong").waitFor(); await p.waitForTimeout(500); assert.equal(await top(), was, "the answers do not move");
  assert.match(await reported(p), ref);
});
/* ───────── Whole sessions with the real store and rules ───────── */
await test("live: sessions 1 to 6 run from the first card to Done", "ear", async (p) => {
  await p.waitForFunction(() => window.__store);
  const seen = new Set(), active = () => p.evaluate(() => { const v = window.__store.view(); return v.k === "ready" ? { a: v.app.progress.active, route: v.app.route, step: v.app.step, n: v.app.progress.sessions.length } : {}; });
  const skip = (ms) => p.evaluate((ms) => window.__store.actions.event({ e: "tick", ms }), ms);
  const go = p.locator('.screen-foot .btn:not([aria-disabled="true"])');
  for (let day = 0; day < 6; day++) {
    for (let guard = 0; ; guard++) {
      assert.ok(guard < 400, "session does not end");
      const { a, route, step } = await active();
      if (route !== "session" || !step) break;
      const where = await p.locator(".where").textContent(), key = JSON.stringify([step, a.answers, a.gapAnswers, a.shadowLine, a.practicePos]);
      seen.add(step.k === "card" ? `${step.phase}.${where.match(/Listen|Read|Say/)?.[0]}` : step.k === "practice" ? `${step.phase}.${step.kind}` : step.k === "dialogue" ? `${step.day}.${step.step}` : step.k);
      if (step.k === "card" && /Listen/.test(where)) { const no = p.locator('.cant'); await no.waitFor(); if ((await no.getAttribute("aria-disabled")) === "true") await play(p); await no.click(); await p.locator(".meanings").waitFor(); if (await p.locator('.meanings .choice[aria-disabled="true"]').count()) await play(p); if (guard % 3) await pick(p, course.entries.find((e) => step.cardId.startsWith(`${e.id}:`)).meaning); else await btn(p, "I don't know").click(); await btn(p, "Continue").click(); }
      else if (step.k === "card" && /Read/.test(where)) { const id = step.cardId.split(":")[0]; await p.getByRole("textbox").fill(course.entries.find((e) => e.id === id).readings[0]); await btn(p, "Check").click(); await btn(p, "Continue").click(); }
      else if (step.k === "card") { await btn(p, "I’ve said it").click(); await btn(p, "I don't know").click(); await btn(p, "Continue").click(); }
      else if (step.k === "practice" && step.kind === "pairs") { if (a.practicePos > 2) await skip(6 * 60000); else { await p.waitForFunction(() => document.querySelector('.choice:not([aria-disabled="true"])')); await p.locator(".choice").first().click(); await go.click(); } }
      else if (step.k === "practice" && step.kind === "dictation") { if (a.practicePos > 1) await skip(6 * 60000); else { await p.getByRole("textbox").fill("はい"); await btn(p, "Check").click(); await go.click(); } }
      else if (step.k === "dialogue" && step.step.startsWith("listen") && step.step !== "listen3") { await play(p); await p.waitForFunction((w) => document.querySelector(".where").textContent !== w || document.querySelector('.screen-foot .btn:not([aria-disabled="true"])'), where); if ((await p.locator(".where").textContent()) === where) await go.click(); }
      else if (step.k === "dialogue" && (step.step === "questions" || step.step === "gaps")) { if (!(await p.locator("[data-tone]").count())) await p.locator(".choice").first().click(); await go.click(); }
      else if (step.k === "stay") { if (step.remainingMs > 0) await skip(step.remainingMs); else await go.click(); }
      else await go.click();
      await p.waitForTimeout(60);
      if (process.env.TRACE) console.log(day, where, key.slice(0, 80));
    }
    const r = await p.evaluate(() => { const v = window.__store.view().app; return { s: v.progress.sessions.at(-1), today: v.today.k }; });
    assert.equal(r.s.completed, true, `session ${day + 1} completed`); assert.ok(r.s.blocks.reduce((x, b) => x + b.seconds, 0) <= 1800);
    await p.evaluate(() => window.__skip(1)); await p.evaluate(() => window.__store.actions.startSession()); await p.locator(".where").waitFor();
  }
  console.log("  seen:", [...seen].sort().join(" "));
}, "&live=1");
await Promise.all(running); await browser.close();
console.log(failed ? `\n${failed} failed` : "\nAll passed"); process.exit(failed ? 1 : 0);
