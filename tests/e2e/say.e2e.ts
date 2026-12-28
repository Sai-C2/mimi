/** A speaking card: said aloud and recorded with Chrome's fake microphone, then its word typed into the model sentence, which Mimi marks. Also checks that the screen is kept awake. */
import { startSession } from "../../src/lib/session.ts";
import type { Progress } from "../../src/types.ts";
import { loadCourse, played } from "./progress.ts";
import { openWith, press, stored, study, verdict } from "./learner.ts";
import { accessible, close, equal, failure, noAnswer, ok } from "./harness.ts";

const DAY = (n: number) => `2027-01-${10 + n}`;
/** Paths of anything in the database that could hold sound. */
const sounds = () => (async () => {
  const db = await new Promise<IDBDatabase>((r, j) => { const q = indexedDB.open("mimi"); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); }), out: string[] = [];
  const walk = (x: unknown, at: string) => { if (x instanceof Blob || x instanceof ArrayBuffer || ArrayBuffer.isView(x) || (typeof x === "string" && /^(blob|data):/.test(x))) out.push(at); else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) walk(v, `${at}.${k}`); };
  for (const n of db.objectStoreNames) walk(await new Promise((r, j) => { const q = db.transaction(n).objectStore(n).getAll(); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); }), n);
  db.close(); return out;
})();

export default async function say() {
  const course = loadCourse();
  let p: Progress, n = 1;
  for (;; n++) {
    ok(n < 14, "No session of the pilot asks a speaking card");
    p = await played(course, Array.from({ length: n }, (_, i) => `${DAY(i + 1)}T20:00:00`));
    const { active } = startSession(structuredClone(p), course, DAY(n + 1), new Date(`${DAY(n + 1)}T20:00:00+08:00`));
    if ([...active.reviews, ...active.fresh].some((id) => id.endsWith(":say"))) break;
  }
  const r = await openWith("say", p, { at: `${DAY(n + 1)}T20:00:00` });
  try {
    await r.context.addInitScript(() => {
      const w = globalThis as unknown as { __awake: { held: number; asked: number } }; w.__awake = { held: 0, asked: 0 };
      Object.defineProperty(navigator, "wakeLock", { value: { request: async () => { w.__awake.asked++; w.__awake.held++; const l = { released: false, release: async () => { if (!l.released) { l.released = true; w.__awake.held--; } } }; return l; } } });
    });
    let page = await r.reopen();
    const awake = async (n: number, message: string) => { await page.waitForFunction((x) => (globalThis as unknown as { __awake: { held: number } }).__awake.held === x, n, { timeout: 3000 }).catch(() => { throw new Error(message); }); };
    await page.getByRole("heading", { name: `Session ${n + 1}` }).waitFor(); await awake(0, "Today does not keep the screen on");
    await press(page, "Start session"); await page.locator(".where").waitFor(); await awake(1, "A session keeps the screen on");
    await study(r, course, { at: (w) => (/Say · /.test(w) ? "stop" : undefined) });

    const d = await stored(page), a = d.active!, id = a.block === "reviews" ? a.reviews[a.reviewPos] : a.fresh[a.freshPos], entry = course.entries.find((e) => id === `${e.id}:say`)!, model = entry.say ?? entry.example;
    ok(entry, `${id} is a speaking card`);
    await noAnswer(page, "speaking card", [model.en]); await accessible(page, "speaking card"); ok((await page.locator("body").innerText()).includes(entry.context), "The situation is shown"); await r.shot("asked");
    await press(page, /^Record/); await page.getByRole("button", { name: "Stop recording" }).waitFor(); await page.waitForTimeout(1200);
    await noAnswer(page, "speaking card, recording", [model.en]); await accessible(page, "recording a sentence"); await r.shot("recording");
    await press(page, "Stop recording"); await page.getByRole("button", { name: "Stop recording" }).waitFor({ state: "detached" }); await noAnswer(page, "speaking card, recorded", [model.en]);
    await press(page, "I’ve said it"); const box = page.getByRole("textbox"); await box.waitFor();
    ok(!(await page.locator("body").innerText()).includes(model.ja), "The word is missing in the sentence"); await accessible(page, "speaking card, the missing word"); await r.shot("missing");
    equal((await stored(page)).reviews.length, d.reviews.length, "Speaking and recording grade nothing");
    await box.pressSequentially("nekotokani"); await press(page, "Check"); equal(await verdict(page), false, "Another word is marked as wrong");
    await page.getByText(model.en, { exact: true }).waitFor(); ok(await page.locator(".answer ruby, .answer [lang=ja]").count(), "The model sentence is shown after the attempt"); await accessible(page, "speaking card, compared");
    await page.getByRole("button", { name: /^(Replay|Play again)/ }).first().click(); await page.waitForTimeout(300);
    await press(page, "Play your recording"); await page.waitForTimeout(500); await r.shot("compared");
    equal(await page.evaluate(sounds), [], "The recording is not stored");
    equal((await stored(page)).reviews.length, d.reviews.length + 1, "Comparing adds no second grade");
    await press(page, "Continue"); await page.waitForFunction((x) => !document.querySelector("h1")?.textContent?.includes(x), model.ja);
    const after = await stored(page), mine = after.reviews.filter((x) => x.cardId === id && x.day === DAY(n + 1));
    equal([after.reviews.length, mine.map((x) => [x.grade, x.typed])], [d.reviews.length + 1, [["again", "ねことかに"]]], "One grade is stored for the speaking card"); ok(mine[0].ms > 1200, "The time until the grade is stored");
    equal(await page.evaluate(sounds), [], "Nothing recorded is left behind"); equal(await page.getByRole("button", { name: "Play your recording" }).count(), 0, "The recording is gone on the next card");
    await page.getByRole("button", { name: /^(Leave|Close|Pause|Stop)/ }).first().click(); await page.locator(".tabs").waitFor(); await awake(0, "Leaving the session lets the screen sleep again");
    equal(r.errors, [], "Page errors and accessibility findings");
  } catch (e) { await failure(r, e); } finally { await close(r); }
}
