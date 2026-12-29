/** Day 15: the second set of tests, from Today to the results on Progress. The first and last items run on screen, the rest is written to the database. */
import { optionOrder } from "../../src/lib/options.ts";
import { testPlan } from "../../src/lib/pairs.ts";
import { PAIR_TEST_SEED } from "../../src/app/store.ts";
import type { Assessment, Course } from "../../src/types.ts";
import { loadCourse, played } from "./progress.ts";
import { assessment, openWith, pickMeaning, press, skipAhead, stored, verdict } from "./learner.ts";
import { accessible, close, equal, failure, noAnswer, noKanji, ok } from "./harness.ts";

const DAY = (n: number) => `2027-01-${10 + n}`;
/** A baseline with results to compare with: 104 of 160 pairs, 4 of 10 questions, 20 of 100 words. */
function baseline(course: Course, list: Assessment[]): Assessment[] {
  const pairs = testPlan(course, PAIR_TEST_SEED), words = course.entries.map((e) => e.id), ten = course.tests.a.questions.map((_, i) => String(i));
  const set = (order: string[], right: (n: number) => boolean) => ({ order, results: Object.fromEntries(order.map((x, n) => [x, right(n)])) });
  return list.map((a) => (a.id === "base-pairs" ? { ...a, ...set(pairs, (n) => n % 20 < 13) } : a.id === "base-dialogue" ? { ...a, ...set(ten, (n) => n < 4) } : a.id === "base-audio" ? { ...a, ...set(words, (n) => n % 5 === 0) } : a));
}
const right = (a: Assessment) => Object.values(a.results).filter(Boolean).length;

export default async function final() {
  const course = loadCourse();
  const p0 = await played(course, Array.from({ length: 14 }, (_, i) => `${DAY(i + 1)}T20:00:00`));
  p0.assessments = baseline(course, p0.assessments);
  const base = (id: string) => p0.assessments.find((a) => a.id === id)!;
  const r = await openWith("final", p0, { at: `${DAY(15)}T19:00:00` });
  try {
    let p = r.page;
    await p.getByRole("heading", { name: /^Day 15/ }).waitFor(); await accessible(p, "today day 15"); await r.shot("today");
    const begin = async () => { await p.locator(".screen-foot, main").getByRole("button", { name: /^(Start|Resume|Next)/ }).first().click(); };
    const results = async (id: string, was: number, of: number) => {
      await p.getByRole("heading", { name: "Finished and saved" }).waitFor();
      const a = await assessment(r, id); await accessible(p, `${id} finished`); await r.shot(`${id.slice(6)}-finished`);
      const t = (await p.locator(".tbl tbody tr").allInnerTexts()).map((x) => x.replace(/\s+/g, " "));
      equal(t, [`Before session 1 ${was} of ${of} ${Math.round((was / of) * 100)}%`, `Today ${right(a)} of ${of} ${Math.round((right(a) / of) * 100)}%`], `${id} shows both results`);
      return a;
    };
    const ready = () => p.waitForFunction(() => document.querySelector('.choice[aria-disabled="false"]'));
    const choices = () => p.getByRole("group", { name: "Which word did you hear?" }).getByRole("button");
    const side = (key: string) => (key.split("/")[1] === "a" ? 0 : 1);

    /* Sound pairs: the same 160 trials as before session 1, in another order. */
    await begin(); await p.getByRole("heading", { level: 1, name: "Sound pairs" }).waitFor(); await accessible(p, "final pairs intro"); await p.getByRole("button", { name: "Start" }).click();
    const plan = (await assessment(r, "final-pairs")).order;
    equal([...plan].sort(), [...base("base-pairs").order].sort(), "The second test has the same trials"); ok(plan.join() !== base("base-pairs").order.join(), "in another order");
    await p.getByText("1 of 160").waitFor(); await ready(); await noKanji(p, "final pairs"); await accessible(p, "final pairs"); await r.shot("pairs");
    await choices().nth(side(plan[0])).click(); equal(await verdict(p), true, "The answer is marked"); await p.getByText("2 of 160").waitFor();
    await skipAhead(r, "final-pairs", 1, { right: (n) => n % 5 !== 0 });
    p = await r.reopen(); await begin(); await p.getByRole("button", { name: "Resume at trial 160" }).click(); await ready();
    await choices().nth(1 - side(plan[159])).click();
    const pairs = await results("final-pairs", 104, 160);
    equal([right(pairs), pairs.results[plan[0]], pairs.results[plan[159]]], [1 + 126, true, false], "Pair results are saved");
    ok((await stored(p)).trials.filter((t) => t.task === "final-pairs").every((t) => t.heldOut && t.voice === "held"), "Test trials use the held-out voice and stay out of practice");

    /* The other unseen dialogue: two listens without text, ten questions. */
    await p.getByRole("button", { name: /^Next:/ }).click(); await p.getByRole("button", { name: "Start" }).click();
    for (const n of [1, 2]) {
      await press(p, "Play"); await p.getByText("Playing", { exact: true }).waitFor(); await noAnswer(p, "final dialogue", course.tests.b.lines.map((l) => l.en)); if (n === 1) { await accessible(p, "final dialogue"); await r.shot("dialogue-listen"); }
      await p.getByText(`${n} of 2 listens`).waitFor({ timeout: 60_000 });
    }
    await press(p, "Go to the questions");
    for (const [i, q] of course.tests.b.questions.entries()) {
      await p.getByRole("heading", { name: q.q }).waitFor(); if (!i) { await noKanji(p, "final questions"); await r.shot("dialogue-question"); }
      await p.locator(".choice").nth(optionOrder(`tb/${i}`, q.options.length).indexOf(i < 8 ? q.answer : (q.answer + 1) % q.options.length)).click();
      await p.getByRole("button", { name: i === 9 ? "Go on to the lines" : "Next question" }).click();
    }
    for (const [i, l] of course.tests.b.lines.entries()) {
      await p.getByText(`${i + 1} of ${course.tests.b.lines.length}`).waitFor(); await p.getByRole("button", { name: "I can’t tell", disabled: false }).waitFor({ timeout: 30_000 }); await noAnswer(p, "final line", course.tests.b.lines.map((x) => x.en));
      await p.getByRole("textbox").fill(l.kana); await p.getByRole("button", { name: "Check" }).click(); equal(await verdict(p), true, "The line is marked"); await p.getByRole("button", { name: /^(Next line|See the result)$/ }).click();
    }
    const talk = await results("final-dialogue", 4, 10); equal(right(talk), 8, "The dialogue score is saved");
    ok(!/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(await p.locator("body").innerText()), "No transcript appears after the test");

    /* Word check: the words met in sessions 1 to 7, by ear. */
    await p.getByRole("button", { name: /^Next:/ }).click(); await p.getByRole("button", { name: "Start" }).click();
    const words = (await assessment(r, "final-audio")).order, first = new Set(p0.sessions.slice(0, 7).map((s) => s.id));
    const met = new Set(p0.reviews.filter((x) => first.has(x.sessionId) && x.first && x.cardId.endsWith(":ear")).map((x) => x.cardId.split(":")[0]));
    equal([...words].sort(), [...met].sort(), "The words met in sessions 1 to 7 are asked");
    const meaning = (id: string) => course.entries.find((e) => e.id === id)!.meaning;
    await p.getByRole("button", { name: "I can’t tell", disabled: false }).waitFor(); await noAnswer(p, "final word check", [meaning(words[0])]); await accessible(p, "final word check");
    await p.getByRole("textbox").fill(course.entries.find((e) => e.id === words[0])!.readings[0]); await p.getByRole("button", { name: "Check" }).click(); await p.getByText("That's what was said.").waitFor();
    await pickMeaning(p, course.entries.find((e) => e.id === words[0])!); equal(await verdict(p), true, "The meaning is marked"); await p.getByRole("button", { name: "Next word" }).click();
    await p.getByText(`2 of ${words.length}`).waitFor();
    await skipAhead(r, "final-audio", 1, { choice: 2, right: () => true });
    p = await r.reopen(); await begin(); await p.getByRole("button", { name: `Resume at word ${words.length}` }).click();
    await p.getByRole("button", { name: "I can’t tell", disabled: false }).click(); await p.getByRole("button", { name: "I don't know", exact: true, disabled: false }).click(); await p.getByRole("button", { name: "See the result" }).click();
    await p.getByRole("heading", { name: "Finished and saved" }).waitFor(); await accessible(p, "final words finished"); await r.shot("words-finished");
    ok((await p.locator("body").innerText()).replace(/\s+/g, " ").includes(`${words.length - 1} of ${words.length}`), "The word score is shown");

    /* Results on Progress, each test on its own row. */
    await p.getByRole("button", { name: "See all results" }).click(); await p.getByRole("heading", { name: "Progress", level: 1 }).waitFor(); await accessible(p, "progress after the final tests");
    ok(/14-day pilot is over/.test(await p.locator("main").innerText()), "Progress says that the pilot is over");
    const table = Object.fromEntries((await p.locator(".tbl.cmp tbody tr").allInnerTexts()).map((x) => { const [a, ...b] = x.split("\t").map((y) => y.replace(/\s+/g, " ").trim()); return [a, b]; }));
    const wordsBefore = words.filter((w) => base("base-audio").results[w]).length;
    equal([table["All 100 words"], table["Words from sessions 1–7"], table["New dialogue"], table["Sound pairs, new voice"]],
      [["20 of 100", "Not repeated"], [`${wordsBefore} of ${words.length}`, `${words.length - 1} of ${words.length}`], ["4 of 10", "8 of 10"], ["104 of 160", "127 of 160"]], "Progress compares each test with its own baseline");
    equal([table["Those words, typed right"][1], /^(\d+) of \1$/.test(table["Sounds typed in its lines"][1])], ["1 of 2", true], "What was typed has its own rows");
    const perContrast = (a: Assessment) => { const o: Record<string, number> = {}; for (const [k, v] of Object.entries(a.results)) { const c = course.pairs.find((x) => x.id === k.split("/")[0])!.contrast; o[c] = (o[c] ?? 0) + (v ? 1 : 0); } return o; };
    equal(["Voicing", "Small っ"].map((n) => table[n]), (["voicing", "sokuon"] as const).map((c) => [`${perContrast(base("base-pairs"))[c]} of 32`, `${perContrast(pairs)[c]} of 32`]), "Each contrast has its own row");
    await r.shot("progress"); await p.locator("#p-t").scrollIntoViewIfNeeded(); await p.locator("#p-t").evaluate((e) => e.scrollIntoView()); await r.shot("progress-tests");
    await p.locator("#p-m").evaluate((e) => e.scrollIntoView()); await r.shot("progress-targets");

    /* The tests are over, and studying goes on. */
    p = await r.reopen(); await p.getByRole("button", { name: "Start session" }).waitFor(); await accessible(p, "today after the tests"); await r.shot("today-after");
    ok((await stored(p)).assessments.filter((a) => a.id.startsWith("final") && a.finishedAt).length === 3, "All three tests are stored as finished");
    equal(r.errors, [], "Page errors and accessibility findings");
  } catch (e) { await failure(r, e); } finally { await close(r); }
}
