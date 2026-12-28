/** Behaviour checks for the screens outside a session, against the fixture gallery. Start `npx vite --port 5181` first, then: node dev/screens.check.mjs */
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const BASE = process.env.BASE ?? "http://localhost:5181/dev/screens.html";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--autoplay-policy=no-user-gesture-required"] });
let failed = 0;
async function test(name, state, fn, { qs = "", clock = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const p = await ctx.newPage(), errors = [], actions = [];
  p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => { const t = m.text(); if (m.type() === "error" && !/404/.test(t)) errors.push(t); if (t.startsWith("action ")) actions.push(t); });
  p.setDefaultTimeout(8000);
  // The gallery sits one folder below the site root, the sound files do not.
  for (const part of ["audio-manifest.json", "a/*", "p/*"]) await p.route(`**/dev/${part}`, async (r) => r.fulfill({ response: await r.fetch({ url: r.request().url().replace("/dev/", "/") }) }));
  try {
    if (clock) await p.clock.install();
    await p.goto(`${BASE}?s=${state}${qs}`); await p.waitForSelector(".screen");
    await fn(p, actions); assert.deepEqual(errors, []); console.log("✓", name);
    if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}check-${state}${qs.replace(/\W/g, "")}.png` });
  } catch (e) { failed++; console.error("✗", name, "\n ", e.message); }
  await ctx.close();
}
const btn = (p, name) => p.getByRole("button", { name }).first();
const SAVE = "&nosave";

await test("welcome: 30 seconds without a file offers a retry, and pressing it starts the wait again", "welcome-download", async (p, actions) => {
  const retry = p.getByRole("button", { name: "Try the download again" });
  await p.clock.runFor(29_000); assert.equal(await retry.count(), 0, "not before 30 s");
  await p.clock.runFor(1_500); await retry.waitFor(); await p.getByText("The download is waiting").waitFor();
  await retry.click(); assert.ok(actions.some((a) => a.includes("retryOffline"))); await retry.waitFor({ state: "detached" });
  await p.clock.runFor(30_500); await retry.waitFor();
}, { clock: true });
await test("welcome: a finished download never offers a retry", "welcome-ready", async (p) => { await p.clock.runFor(60_000); assert.equal(await p.getByRole("button", { name: "Try the download again" }).count(), 0); }, { clock: true });
await test("today: a waiting update is announced with the plain instruction", "today-update", async (p) => { await p.getByText("An update is ready. Close Mimi completely and open it again.").waitFor(); });
for (const s of ["today-notice", "settings-notice"]) await test(`${s}: a download notice shows although the app is ready`, s, async (p) => { await p.getByText(/A newer version could not be downloaded yet/).waitFor(); });
await test("welcome: the reason for a second download is shown while it runs", "welcome-evicted", async (p) => { await p.getByText(/removed some offline files/).waitFor(); });
await test("today: a finished day counts reviews by skill, and new prompts as met", "today-done", async (p) => {
  const rows = await p.locator(".tally").innerText(); assert.match(rows, /Listening reviews/); assert.match(rows, /New prompts\n6 of 6 met/); assert.equal(await p.getByText("Right", { exact: true }).count(), 0);
});
for (const [state, open, answer] of [
  ["words-resume", /^Resume/, async (p) => { await p.getByRole("button", { name: "I can’t tell", disabled: false }).click(); await p.getByRole("button", { name: "I don't know", exact: true, disabled: false }).click(); }],
  ["pairs-resume", /^Resume/, async (p) => { await p.waitForFunction(() => document.querySelector('.choice[aria-disabled="false"]')); await p.locator(".choice").first().click(); }],
  ["dialogue-questions", /^Resume/, async (p) => { await p.locator(".choice").first().click(); }],
]) await test(`${state}: an answer that was not stored leaves the test where it was`, state, async (p) => {
  await btn(p, open).click(); await p.waitForTimeout(400);
  const place = () => p.locator("body").innerText().then((t) => t.match(/\d+ of \d+/)?.[0]);
  const at = await place(); assert.ok(at, "a place is shown");
  await answer(p); await p.waitForTimeout(500); assert.equal(await place(), at); assert.equal(await p.locator("[data-right], .choice[data-tone]").count(), 0, "no verdict");
}, { qs: SAVE });
await browser.close();
console.log(failed ? `\n${failed} failed` : "\nAll passed"); process.exit(failed ? 1 : 0);
