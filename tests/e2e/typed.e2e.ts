/** 予約 on its reading day: a wrong answer is corrected mora by mora, retried without a second grade, then a speaking card. */
import { loadCourse, played } from "./progress.ts";
import { openWith, pickMeaning, press, stored, study, verdict } from "./learner.ts";
import { accessible, close, equal, failure, ok } from "./harness.ts";

export default async function typed() {
  const course = loadCourse(), word = course.entries.find((e) => e.written === "予約")!;
  // Words before 予約 are marked as heard on day 0, so 予約 is the first new word, as in the worked example.
  const before = course.entries.filter((e) => e.id !== word.id && e.lesson <= word.lesson).map((e) => e.id);
  const p = await played(course, ["2027-01-11T20:00:00", "2027-01-12T21:00:00"], { heard: before, grade: (id, _t, day) => (id === word.id && day === 0 ? "again" : "good") });
  const r = await openWith("typed", p, { at: "2027-01-13T07:00:00" });
  try {
    await press(r.page, "Start session");
    await study(r, course, { at: async () => { if (await r.page.getByText("予約", { exact: true }).count()) return "stop"; } });
    const field = r.page.getByRole("textbox");
    await accessible(r.page, "reading card"); await r.shot("asked");
    await field.pressSequentially("yoyakku"); equal(await field.inputValue(), "よやっく", "Romaji becomes kana while typing");
    await press(r.page, "Check"); await r.page.getByText(/extra small っ/).first().waitFor();
    equal(await r.page.locator(".mora.extra").allTextContents(), ["っ"], "Exactly the extra っ is marked");
    await accessible(r.page, "correction"); await r.page.waitForTimeout(400); await r.shot("corrected");
    await field.pressSequentially("ヨヤク"); await press(r.page, "Check again");
    await r.page.getByRole("heading", { name: word.meaning }).waitFor(); await r.page.waitForTimeout(400); await r.shot("right");
    // Closed while reading the answer: it comes back answered, not as a fresh question.
    await r.reopen(); await press(r.page, "Resume session"); await r.page.getByRole("heading", { name: word.meaning }).waitFor(); equal(await r.page.getByRole("textbox").count(), 0, "An answered card is not asked again");
    await press(r.page, "Continue");
    const mine = (await stored(r.page)).reviews.filter((x) => x.cardId === `${word.id}:eye`);
    equal(mine.map((x) => [x.grade, x.typed]), [["again", "よやっく"]], "Only the first answer is graded");

    // Reporting a card suspends it.
    await study(r, course, { at: (w) => (/(Listen|Read|Say) · /.test(w) ? "stop" : undefined) });
    const was = (await stored(r.page)).reviews.length;
    const now = (await stored(r.page)).active!, cardId = (now.block === "reviews" ? now.reviews[now.reviewPos] : now.fresh[now.freshPos])!;
    await press(r.page, "I can’t tell"); await pickMeaning(r.page, course.entries.find((e) => cardId.startsWith(`${e.id}:`))!); await verdict(r.page);
    await press(r.page, "This looks wrong"); await accessible(r.page, "report sheet"); await r.page.getByRole("textbox").fill("The pitch sounds odd"); await r.page.waitForTimeout(300); await r.shot("report");
    await r.page.getByRole("dialog").getByRole("button").last().click(); await r.page.getByRole("dialog").waitFor({ state: "detached" });
    const d = await stored(r.page);
    equal([d.reviews.length, d.issues.length, d.issues[0].note], [was + 1, 1, "The pitch sounds odd"], "The report is logged and adds no grade of its own");
    ok(d.cards.find((c) => c.id === d.issues[0].cardId).suspended, "The reported card is suspended");
    equal(r.errors, [], "Page errors and accessibility findings");
  } catch (e) { await failure(r, e); } finally { await close(r); }
}
