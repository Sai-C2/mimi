/** Plays the session screen the way a learner would, checking each screen on the way. */
import type { Locator, Page } from "playwright-core";
import { optionOrder } from "../../src/lib/options.ts";
import { dictationPool } from "../../src/lib/session.ts";
import type { ActiveSession, Assessment, Card, Course, Entry, Progress } from "../../src/types.ts";
import { accessible, disk, equal, noAnswer, noKanji, ok, rig, seed, type Options, type Rig } from "./harness.ts";
import { rows } from "./progress.ts";

/** Opens the app with stored progress already in place, and waits until it can run offline. */
export async function openWith(name: string, p: Progress, o: Options = {}): Promise<Rig> {
  const r = await rig(name, o);
  await r.page.goto(r.site.url);
  await r.page.getByText("Ready for offline use", { exact: true }).waitFor({ timeout: 60_000 });
  await seed(r.page, rows(p) as never);
  await r.reopen();
  return r;
}
export const stored = async (page: Page) => { const d = (await disk(page))!; return { ...d, active: d.meta.active as ActiveSession | null }; };
export const asProgress = (d: Awaited<ReturnType<typeof stored>>): Progress => ({ ...d, settings: d.meta.settings, active: d.active }) as unknown as Progress;

/** One stored test. */
export const assessment = async (r: Rig, id: string): Promise<Assessment> => (await disk(r.page))!.assessments.find((a) => a.id === id);
/** Finishes all but the last `left` items directly in the database, so the run stays short. The screens still do the first and last ones. Reopen the app afterwards. */
export async function skipAhead(r: Rig, id: string, left: number, o: { choice?: number; /** Whether the n-th skipped item was right. */ right?(n: number): boolean } = {}) {
  const a = await assessment(r, id), todo = a.order.filter((x) => !(x in a.results)).slice(0, -left);
  await seed(r.page, { assessments: [{ ...a, results: { ...a.results, ...Object.fromEntries(todo.map((x, n) => [x, o.right?.(n) ?? false])) }, ...(o.choice === undefined ? {} : { choices: { ...a.choices, ...Object.fromEntries(todo.map((x) => [x, o.choice!])) } }) }] });
}

const header = async (p: Page) => ((await p.locator(".where").first().textContent({ timeout: 8000 })) ?? "").trim();
const main = (p: Page): Locator => p.locator(".screen-foot");
/** Buttons that wait for the audio use aria-disabled, so they stay reachable for VoiceOver. */
export const press = async (p: Page, name: string | RegExp, timeout = 60_000) => {
  const b = p.getByRole("button", { name, exact: typeof name === "string", disabled: false }).first();
  await b.click({ timeout });
};
/**
 * Fast-forwards to three seconds before the end of the current block, then lets real time cross the limit, so that sounds
 * that start in the next block play in real time. Every timer on the way fires, so the session counts it second by second.
 */
export async function runOut(p: Page): Promise<void> {
  const [m, s] = /(\d+):(\d\d)/.exec((await p.locator(".time, .screen-foot").allTextContents()).join(" "))!.slice(1).map(Number), skip = m * 60 + s - 3;
  if (skip <= 0) return;
  const goal = Object.values((await stored(p)).active!.ms).reduce((x, y) => x + y, 0) + skip * 1000 - 6000; // time is written every five seconds
  // In short pieces with a real pause after each. The database answers in real time, and Mimi gives up on one that stays silent for ten seconds.
  for (let left = skip; left > 0; left -= 4) { await p.clock.runFor(Math.min(left, 4) * 1000); await p.waitForTimeout(15); }
  for (let i = 0; ; i++) {
    const a = (await stored(p)).active;
    if (!a || Object.values(a.ms).reduce((x, y) => x + y, 0) >= goal) return;
    if (i > 200) throw new Error("The session clock did not keep up"); 
    await p.waitForTimeout(50);
  }
}

/** Chooses among the four meanings: the right one, or the first of the others. */
export async function pickMeaning(p: Page, entry: Entry, right = true) {
  const all = p.locator(".meanings .choice"); await p.waitForFunction(() => document.querySelector('.meanings .choice:not([aria-disabled="true"])'), null, { timeout: 60_000 });
  const texts = (await all.allInnerTexts()).map((x) => x.trim()), at = texts.indexOf(entry.meaning);
  equal([texts.length, new Set(texts).size, at >= 0], [4, 4, true], `Four different meanings with ${entry.meaning} among them: ${texts}`);
  await all.nth(right ? at : at === 0 ? 1 : 0).click();
}
/** What the character says about the answer. */
export const verdict = async (p: Page): Promise<boolean> => { const t = p.locator(".talk[data-right]"); await t.waitFor(); return (await t.getAttribute("data-right")) === "true"; };
export type Seen = { steps: string[]; checked: Set<string> };
export type Play = {
  /** Whether ear and say cards are answered right. */ grade?(e: Entry, c: Card): boolean;
  /** Called once per screen, before anything is pressed. Return "stop" to hand control back. */ at?(where: string): Promise<"stop" | void> | "stop" | void;
  shots?: boolean; pairs?: number;
};
/** Runs until the session is over, or until `at` returns "stop". */
export async function study(r: Rig, course: Course, o: Play = {}): Promise<Seen> {
  const steps: string[] = [], checked = new Set<string>();
  const once = async (key: string, shot = true) => { if (checked.has(key)) return; checked.add(key); await accessible(r.page, key); if (o.shots && shot) { await r.page.waitForTimeout(450); await r.shot(key); } };
  for (let guard = 0; guard < 300; guard++) {
    const p = r.page;
    await p.waitForFunction(() => document.querySelector(".where, .tabs"));
    if (await p.locator(".tabs").count()) return { steps, checked };
    const where = await header(p);
    if (steps.at(-1) !== where) { steps.push(where); if (process.env.E2E_TRACE) console.log("   ", where); }
    if ((await o.at?.(where)) === "stop") return { steps, checked };
    const d = await stored(p), a = d.active!; if (process.env.E2E_TRACE) console.log("      ", JSON.stringify(a.ms));
    const same = async () => { await p.waitForFunction((w) => document.querySelector(".where")?.textContent?.trim() !== w || !document.querySelector(".where"), where, { timeout: 60_000 }); };

    const kind = /(Listen|Read|Say) · \d+ of \d+/.exec(where)?.[1];
    if (kind) {
      const id = a.block === "finish" ? a.misses[a.reaskPos] : a.block === "reviews" ? a.reviews[a.reviewPos] : a.fresh[a.freshPos];
      const card = d.cards.find((c) => c.id === id) as Card, entry = course.entries.find((e) => e.id === card.entryId)!;
      if (kind === "Listen") {
        // A repeat at the end of the session is typed too.
        const n = checked.has("ear-wrong") ? (checked.has("ear-right") ? 2 : 1) : 0, sound = entry.readings[0];
        await p.getByRole("button", { name: "I can’t tell", disabled: false }).waitFor({ timeout: 60_000 });
        await noAnswer(p, `ear card before typing ${where}`, [entry.meaning]); await once("ear-type");
        if (n === 2) await press(p, "I can’t tell"); else { await p.getByRole("textbox").fill(n === 0 ? `${sound}ん` : sound); await press(p, "Check"); }
        await p.getByRole("heading", { name: "What does it mean?" }).waitFor();
        equal(await p.locator(".choice[data-tone]").count(), 0, "Typing does not point to the meaning");
        ok((await stored(p)).reviews.length === d.reviews.length, "Typing grades nothing");
        await once(["ear-wrong", "ear-right", "ear-cant"][n]);
        if (n === 0) equal(await p.locator(".mora.extra").allTextContents(), ["ん"], "The extra sound is marked");
        await p.locator(".meanings").waitFor({ timeout: 60_000 }); await noKanji(p, `ear card, choosing ${where}`); await once("ear-meanings");
        const right = o.grade?.(entry, card) ?? true; await pickMeaning(p, entry, right);
        await p.getByRole("heading", { name: entry.meaning, exact: true }).waitFor(); equal(await verdict(p), right, `Mimi marks “${entry.meaning}”`); await once(right ? "ear-good" : "ear-missed");
        equal((await stored(p)).reviews.length - d.reviews.length, a.block === "finish" ? 0 : 1, "One answer is one grade, and a repeat is none"); await p.waitForTimeout(450);
        await press(p, "Continue");
      } else if (kind === "Read") {
        ok((await p.locator(".eye-word").textContent())!.includes(entry.written), "The word is shown in kanji"); await once("eye");
        await p.getByRole("textbox").fill(entry.readings[0]); await press(p, "Check"); equal(await verdict(p), true, "A right reading is marked"); await press(p, "Continue");
      } else {
        const model = entry.say ?? entry.example;
        await noAnswer(p, `say card ${where}`); ok(!(await p.locator("body").innerText()).includes(model.ja), "The model stays hidden until the attempt"); await once("say");
        await press(p, "I’ve said it"); await p.getByRole("textbox").waitFor(); ok(!(await p.locator("body").innerText()).includes(model.ja), "The word is still missing"); await once("say-type");
        const right = o.grade?.(entry, card) ?? true; if (right) { await p.getByRole("textbox").fill(entry.readings[0]); await press(p, "Check"); } else await press(p, "I don't know");
        equal(await verdict(p), right, "The missing word is marked"); await once("say-model"); await press(p, "Continue");
      }
      await same();
    } else if (/Minimal pairs · (\d+)/.test(where)) {
      const n = Number(/· (\d+)/.exec(where)![1]);
      if (n > (o.pairs ?? 2)) { await runOut(p); await same(); continue; }
      await p.waitForFunction(() => document.querySelector('.choice:not([aria-disabled="true"])'), null, { timeout: 30_000 });
      await noKanji(p, "pair trial"); await once("pairs");
      await p.locator(".choice").first().click(); await verdict(p); await once("pairs-answer"); await press(p, "Next"); await same();
    } else if (/Dictation · (\d+)/.test(where)) {
      const n = Number(/· (\d+)/.exec(where)![1]), phase = a.block === "reviews" ? "ear2" : "practice";
      if (n > 2) { await runOut(p); await same(); continue; }
      const s = dictationPool(a, asProgress(d), course, phase)[a.practicePos]!;
      await noAnswer(p, `dictation ${where}`, [s.en]); await once("dictation");
      await p.getByRole("textbox").fill(n === 1 ? s.kana.slice(0, 2) : s.kana); await press(p, "Check");
      await p.getByRole("heading", { name: n === 1 ? /^\d+ of \d+/ : /^Every \w+ is right/ }).waitFor(); await once(`dictation-${n === 1 ? "wrong" : "right"}`);
      await press(p, /^(Next sentence|Finish)$/); await same();
    } else if (/Listen \d of \d/.test(where)) {
      const x = course.dialogues.find((y) => y.id === a.dialogueId)!, hidden = [x.title, ...x.lines.map((l) => l.en)];
      await noAnswer(p, where, hidden);
      const last = /Listen (\d) of \1/.test(where);
      if (await p.getByRole("button", { name: "Play", exact: true }).count()) await press(p, "Play");
      await p.getByRole("button", { name: /^Playing/ }).waitFor(); await once(`listen-${last ? "last" : "first"}`); await noAnswer(p, `${where}, playing`, hidden);
      if (last) await press(p, a.dialogueDay === "B" ? "Fill the gaps" : /^Answer \d questions$/);
      await same();
    } else if (/Question (\d) of (\d)/.test(where)) {
      const x = course.dialogues.find((y) => y.id === a.dialogueId)!, i = Number(/Question (\d)/.exec(where)![1]) - 1, q = x.questions[i];
      await noKanji(p, where); await once("question");
      await p.locator(".choice").nth(optionOrder(`${x.id}/${i}`, 3).indexOf(i === 1 ? (q.answer + 1) % 3 : q.answer)).click(); await noKanji(p, `${where}, answered`); await once("question-answer");
      await main(p).getByRole("button").first().click(); await same();
    } else if (/Listen with kana/.test(where)) { await noKanji(p, where); await once("kana-listen"); await press(p, "Show kanji and notes"); await same(); }
    else if (/Kanji and notes/.test(where)) { ok(await p.locator("ruby").count(), "Kanji has readings above it"); await once("kanji"); await press(p, "Finish the dialogue"); await same(); }
    else if (/Kana$/.test(where)) { await noKanji(p, where); await once("kana"); await press(p, "Listen again with the text"); await same(); }
    else if (/Gap (\d) of (\d)/.test(where)) {
      const x = course.dialogues.find((y) => y.id === a.dialogueId)!, i = Number(/Gap (\d)/.exec(where)![1]) - 1, g = x.gaps[i];
      await once("gap"); await p.locator(".choice").nth(i === 1 ? (g.answer + 1) % g.options.length : g.answer).click(); await once("gap-answer");
      await press(p, /^(Next gap|Shadow the lines)$/); await same();
    } else if (/Line (\d+) of (\d+)/.test(where)) {
      await once("shadow");
      if (!checked.has("record")) {
        await press(p, /^Record/); await p.getByRole("button", { name: /^Stop/ }).waitFor(); await p.waitForTimeout(700); await once("record"); await press(p, /^Stop/);
        await press(p, "Play your recording"); await once("recorded");
      }
      await press(p, /^(Next line|Finish the dialogue|Finish practice)$/); await same();
    } else if (/Free listening|An earlier dialogue/.test(where)) {
      await once("free");
      if (a.block === "dialogue") await runOut(p);
      const go = p.getByRole("button", { name: /^(Continue|Go on)$/ }); await go.click(); await same();
    } else if (await p.getByRole("heading", { name: /^Session \d+ is saved$/ }).count()) {
      await once("summary"); await press(p, "Done"); await p.locator(".tabs").waitFor();
    } else throw new Error(`No idea what to do at “${where}”`);
  }
  throw new Error(`The session did not end. Steps: ${steps.join(" → ")}`);
}
