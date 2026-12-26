/** The second session with day B of dialogue 1, force-closed three times on the way, then finished without a network. */
import { loadCourse, played } from "./progress.ts";
import { openWith, stored, study } from "./learner.ts";
import { close, equal, failure, ok } from "./harness.ts";

export default async function sessionB() {
  const course = loadCourse(), p = await played(course, ["2027-01-11T20:00:00"], { grade: () => "again" });
  const r = await openWith("b", p, { at: "2027-01-12T19:00:00" });
  try {
    await r.page.getByRole("heading", { name: "Session 2" }).waitFor(); await r.shot("today");
    await r.page.getByRole("button", { name: "Start session" }).click();
    const steps: string[] = [];
    const interrupt = async (at: RegExp) => {
      steps.push(...(await study(r, course, { shots: true, at: (w) => (at.test(w) ? "stop" : undefined) })).steps);
      const before = await stored(r.page);
      await r.reopen();
      await r.page.getByRole("button", { name: "Resume session" }).waitFor();
      const after = await stored(r.page);
      equal([after.reviews, after.active!.block, after.active!.dialogueStep, after.active!.gapAnswers], [before.reviews, before.active!.block, before.active!.dialogueStep, before.active!.gapAnswers], `Nothing is lost when Mimi is closed at ${at}`);
      ok(after.active!.ms.dialogue >= before.active!.ms.dialogue - 5000, "At most five seconds of time are lost");
      await r.shot(`resume-${after.active!.block}`);
      await r.page.getByRole("button", { name: "Resume session" }).click();
    };
    await interrupt(/Listen · 2 of/);
    await interrupt(/Gap 3 of 5/);
    await r.site.stop(); // From here on there is no server at all.
    await interrupt(/Line 2 of/);
    steps.push(...(await study(r, course, { shots: true })).steps);
    let from = 0;
    for (const want of ["Listen · 1 of", "Listen 1 of 1", "Gap 1 of 5", "Gap 5 of 5", "Line 1 of", "Free listening"]) { const i = steps.findIndex((s, k) => k >= from && s.includes(want)); ok(i >= 0, `“${want}” is missing or out of order in ${steps.join(" → ")}`); from = i; }
    const d = await stored(r.page);
    equal([d.sessions.length, d.sessions.at(-1).completed, d.sessions.at(-1).dialogueDay, d.active], [2, true, "B", null], "The offline session is stored as completed");
    equal(new Set(d.reviews.map((x) => x.id)).size, d.reviews.length, "No review is stored twice");
    ok(d.reviews.filter((x) => x.day === "2027-01-12").length >= 4, "Reviews and new prompts are stored");
    equal(r.errors, [], "Page errors and accessibility findings");
  } catch (e) { await failure(r, e); } finally { await close(r); }
}
