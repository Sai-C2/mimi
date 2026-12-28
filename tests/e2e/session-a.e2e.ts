/** The first session, start to finish, with real audio: dictation, new words, dialogue 1 day A, minimal pairs, finish. */
import { loadCourse, played } from "./progress.ts";
import { openWith, stored, study } from "./learner.ts";
import { accessible, close, equal, failure, focusOrder, ok } from "./harness.ts";

export default async function sessionA() {
  const course = loadCourse(), r = await openWith("a", await played(course, []));
  try {
    await r.page.getByRole("heading", { name: "Session 1" }).waitFor();
    await r.shot("today"); await accessible(r.page, "today"); await focusOrder(r.page, "today");
    // Two quick taps on Start must open one session.
    await r.page.getByRole("button", { name: "Start session" }).dblclick();
    let first = true;
    const seen = await study(r, course, { shots: true, grade: () => { const right = !first; first = false; return right; } });

    const order = ["Dialogue Listen 1 of 2", "Listen 2 of 2", "Question 1 of 3", "Question 2 of 3", "Question 3 of 3", "Kana", "Listen with kana", "Kanji and notes", "Free listening"];
    let from = 0;
    for (const want of order) { const i = seen.steps.findIndex((s, k) => k >= from && s.includes(want.replace("Dialogue ", ""))); ok(i >= 0, `“${want}” is missing or out of order in ${seen.steps.join(" → ")}`); from = i; }
    for (const need of ["ear-type", "ear-wrong", "ear-right", "ear-cant", "ear-meanings", "ear-good", "ear-missed", "dictation", "pairs", "summary"]) ok(seen.checked.has(need), `${need} was not shown`);

    const d = await stored(r.page), s = d.sessions[0];
    equal([d.sessions.length, s.completed, s.dialogueCompleted, s.dialogueDay, d.active], [1, true, true, "A", null], "One completed session is stored");
    equal(d.reviews.length, 3, "Three new prompts were recorded once each, and asking a miss again added none");
    equal(d.reviews.map((x) => x.grade).sort(), ["again", "good", "good"], "Grades are stored");
    ok(d.reviews.every((x) => x.ms > 0), "Response times are stored");
    const sec = Object.fromEntries(s.blocks.map((b: { name: string; seconds: number }) => [b.name, b.seconds]));
    ok(sec.dialogue >= 600, `The dialogue kept its ten minutes (${sec.dialogue} s)`);
    ok(sec.reviews <= 600 && sec.new <= 240 && sec.practice <= 361, `Block limits hold: ${JSON.stringify(sec)}`);
    ok(Object.values(sec).reduce((x: number, y) => x + (y as number), 0) <= 1800, "The session stays within 30 minutes");
    equal(s.questions, { correct: 2, total: 3 }, "Question score");
    await r.page.getByRole("heading", { name: /^Done/ }).waitFor(); await accessible(r.page, "today done"); await r.shot("today-done");
    equal(r.errors, [], "Page errors and accessibility findings");
  } catch (e) { await failure(r, e); } finally { await close(r); }
}
