/**
 * Captures every study session state from the fixture gallery. Start `npx vite --port 5181` first, then:
 *   node dev/session.shots.mjs [390|375|430|kb|375kb] [name pattern] [text size in %]
 * Chrome on Linux has no Hiragino or SF. FONTS may point to a node_modules folder with @fontsource Noto Sans JP/SC/TC and Inter,
 * which then stand in for them in the pictures only. The app loads no remote fonts.
 */
import { chromium } from "playwright-core";
import fs from "node:fs";
const base = process.env.BASE ?? "http://localhost:5181/dev/session.html", OUT = process.env.OUT ?? new URL("../evidence/screens/session/", import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const F = process.env.FONTS;
const inl = (pkg, files, fam) => files.map((f) => fs.readFileSync(`${F}${pkg}/${f}`, "utf8").replace(/url\(\.\/files\//g, `url(https://fonts.test/${pkg}/files/`).replace(/font-family: '[^']+'/g, `font-family: '${fam}'`)).join("\n");
const css = !F ? "" : inl("@fontsource/noto-sans-jp", ["400.css","500.css","700.css"], "Hiragino Sans") + inl("@fontsource/noto-sans-sc", ["400.css"], "PingFang SC") + inl("@fontsource/noto-sans-tc", ["400.css"], "PingFang TC") + inl("@fontsource-variable/inter", ["index.css"], "SF Pro Text");
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--autoplay-policy=no-user-gesture-required"] });
const SIZES = { "390": [390,844], "375": [375,667], "430": [430,932], "kb": [390,500], "375kb": [375,400] };
export async function open(size, state, qs = "") {
  const [width, height] = SIZES[size];
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, reducedMotion: process.env.MOTION ? "no-preference" : "reduce" });
  await ctx.route("https://fonts.test/**", (r) => { const p = F + new URL(r.request().url()).pathname.slice(1); r.fulfill({ path: p, contentType: "font/woff2", headers: { "access-control-allow-origin": "*" } }); });
  await ctx.addInitScript((css) => { const f = () => document.head.append(Object.assign(document.createElement("style"), { textContent: css })); document.head ? f() : document.addEventListener("DOMContentLoaded", f); }, css);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("PAGEERROR", state, e.message)); page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", state, m.text()); });
  await page.goto(`${base}?s=${state}${qs}`); await page.waitForSelector(".screen");
  await page.waitForTimeout(80);
  return page;
}
const B = (n) => (p) => p.getByRole("button", { name: n, exact: typeof n === "string" }).first().click();
const playOnce = async (p) => { await p.locator("button.play").first().click(); await p.waitForTimeout(140); };
const playAll = async (p) => { await p.locator("button.play").first().click(); await p.waitForTimeout(900); };
const type = (t) => async (p) => { await p.locator(".field").fill(""); await p.locator(".field").pressSequentially(t); };
const hold = (p) => p.evaluate(() => { window.__audio.mode = "hold"; });
const fail = (p) => p.evaluate(() => { window.__audio.mode = "fail"; });
const CANT = B("I can’t tell");
export const S = {
  "ear-1-arrive": ["ear", []], "ear-2-playing": ["ear", [hold, playOnce]], "ear-3-wrong": ["ear", [playOnce, type("yoyakku"), B("Check"), playOnce]], "ear-3-right": ["ear", [playOnce, type("yoyaku"), B("Check"), playOnce]], "ear-3-cant": ["ear", [playOnce, CANT, playOnce]], "ear-4-reveal": ["ear", [playOnce, CANT, B("I don't know")]], "ear-5-error": ["ear", [fail, playOnce]],
  "ear-new-reveal": ["ear-new", [playOnce, CANT, B("I don't know")]], "ear-loan-reveal": ["ear-loan", [playOnce, CANT, B("I don't know")]], "ear-reask": ["ear-reask", [playOnce]], "ear-reask-reveal": ["ear-reask", [playOnce, B("I don't know")]],
  "report-sheet": ["ear", [playOnce, CANT, B("I don't know"), B("This looks wrong")]],
  "eye-1": ["eye", []], "eye-2-wrong": ["eye", [type("yoyakku"), B("Check"), (p) => p.waitForTimeout(150)]], "eye-3-kanji-hint": ["eye", [type("予約"), B("Check")]], "eye-4-right": ["eye", [type("yoyakku"), B("Check"), type("yoyaku"), B("Check again"), (p) => p.waitForTimeout(150)]], "eye-long-wrong": ["eye-long", [type("toyobi"), B("Check"), (p) => p.waitForTimeout(150)]], "eye-reask": ["eye-reask", []],
  "say-1": ["say", []], "say-2-recording": ["say", [(p) => p.getByRole("button", { name: /Record/ }).click()]], "say-3-type": ["say", [B(/said it/), (p) => p.waitForTimeout(150)]], "say-3-model": ["say", [B(/said it/), B("I don't know"), (p) => p.waitForTimeout(150)]], "say-4-compare": ["say", [(p) => p.getByRole("button", { name: /Record/ }).click(), B(/said it/), type("yoyaku"), B("Check"), (p) => p.waitForTimeout(150)]], "say-5-denied": ["say", [(p) => p.evaluate(() => { window.__mic.mode = "denied"; }), (p) => p.getByRole("button", { name: /Record/ }).click()]],
  "dlg-a1-listen1": ["listen1", []], "dlg-a1-playing": ["listen1", [hold, async (p) => { await playOnce(p); for (let i = 0; i < 3; i++) { await p.evaluate(() => window.__audio.end()); await p.waitForTimeout(40); } }]], "dlg-a2-listen2": ["listen2", []], "dlg-a2-heard": ["listen2", [playAll]], "dlg-a1-error": ["listen1", [fail, playOnce]],
  "dlg-a3-question": ["questions", []], "dlg-a3-wrong": ["questions", [(p) => p.locator(".choice").nth(1).click()]], "dlg-a3-right": ["questions", [(p) => p.locator(".choice").nth(0).click()]],
  "dlg-a4-kana": ["kana", []], "dlg-a4-kana-d1-english": ["kana-d1", [B("English")]], "dlg-a5-follow": ["listen3", [hold, async (p) => { await playOnce(p); for (let i = 0; i < 2; i++) { await p.evaluate(() => window.__audio.end()); await p.waitForTimeout(40); } await p.waitForTimeout(300); }]],
  "dlg-a6-kanji": ["kanji", []], "dlg-a6-grammar": ["kanji-d1", [(p) => p.evaluate(() => document.querySelector(".grammar").scrollIntoView())]], "dlg-a6-word": ["kanji-d1", [(p) => p.locator(".word").nth(3).click()]],
  "dlg-b1-listen": ["listenB", []], "dlg-b2-gap": ["gaps", []], "dlg-b2-wrong": ["gaps", [(p) => p.locator(".choice").nth(2).click()]], "dlg-b2-right": ["gaps-d3", [(p) => p.locator(".choice").nth(0).click()]], "dlg-b3-shadow": ["shadow", []], "dlg-b3-shadow-long": ["shadow-long", [B("Loop"), B("English")]], "dlg-b3-both": ["shadow", [B("Record"), B("Stop recording")]], "dlg-b3-recording": ["shadow", [B("Record")]], "dlg-b3-denied": ["shadow", [(p) => p.evaluate(() => { window.__mic.mode = "denied"; }), B("Record")]],
  "stay": ["stay", []], "stay-text": ["stay", [B("Text")]], "stay-open": ["stay-open", []], "replay": ["replay", []],
  "pairs-1": ["pairs", [playOnce]], "pairs-2-right": ["pairs", [playOnce, (p) => p.locator(".choice").nth(1).click()]], "pairs-3-wrong": ["pairs", [playOnce, (p) => p.locator(".choice").nth(0).click()]],
  "dict-1": ["dictation", [playOnce]], "dict-2-typed": ["dictation", [playOnce, type("hai. konon")]], "dict-3-result": ["dictation", [playOnce, type("hai. kono nimotuwa tottemo omoides"), B("Check"), (p) => p.waitForTimeout(150)]],
  "practice-shadow": ["shadowing", []], "summary": ["summary", []], "summary-paused": ["summary-short", []],
};
const [size = "390", pat = ".", text = ""] = process.argv.slice(2);
for (const [n, [state, acts]] of Object.entries(S)) {
  if (!new RegExp(pat).test(n)) continue;
  const p = await open(size, state, text ? `&text=${text}` : "");
  try { for (const a of acts) { await a(p); await p.waitForTimeout(40); } } catch (e) { console.log("FAIL", n, e.message.split("\n")[0]); }
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150);
  const o = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth, sh: document.documentElement.scrollHeight, h: innerHeight }));
  if (o.sw > o.w) console.log("OVERFLOW-X", n, o);
  await p.screenshot({ path: `${OUT}${n}@${size}${text ? `-t${text}` : ""}.png` });
  if (process.env.FULL && o.sh > o.h + 1) await p.screenshot({ path: `${OUT}${n}@${size}${text ? `-t${text}` : ""}-full.png`, fullPage: true });
  await p.context().close();
}
await browser.close();
