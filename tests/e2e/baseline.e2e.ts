/** First launch from the Home Screen: download, sound check, then the baseline with interruptions. */
import type { Course } from "../../src/types.ts";
import { accessible, close, disk, equal, failure, focusOrder, noAnswer, noKanji, ok, rig, seed } from "./harness.ts";
import { assessment as row, skipAhead } from "./learner.ts";

export default async function baseline() {
  const r = await rig("baseline");
  try {
    let p = r.page;
    await p.goto(r.site.url);
    await p.getByRole("heading", { level: 1, name: "Hear Japanese before you read it" }).waitFor();
    await accessible(p, "welcome"); await r.shot("welcome-download");
    const next = p.getByRole("button", { name: "Continue to the sound check" });
    await p.getByText("Ready for offline use", { exact: true }).waitFor({ timeout: 60_000 });
    await r.shot("welcome-ready"); await next.click();
    ok(await p.getByRole("button", { name: "I heard it" }).isDisabled(), "Sound must play before it can be confirmed");
    await p.getByRole("button", { name: "Play", exact: true }).click();
    await p.getByRole("button", { name: "I heard it", disabled: false }).click();
    await accessible(p, "welcome keep"); await r.shot("welcome-keep");
    await p.getByRole("button", { name: "Continue to the baseline" }).click();
    await p.getByRole("navigation", { name: "Main" }).waitFor();
    await r.shot("today"); await accessible(p, "today baseline"); await focusOrder(p, "today baseline");
    const course: Course = await p.evaluate(async () => (await fetch("course.json")).json());

    /* Word check: hidden until Reveal, "I don't know it" shows nothing, resume after a force close. */
    await seed(p, { assessments: [{ id: "base-paper", startedAt: "2027-01-11T00:00:00Z", finishedAt: "2027-01-11T01:00:00Z", day: "2027-01-11", order: [], results: {} }] });
    p = await r.reopen();
    await p.getByRole("button", { name: /^(Start|Resume|Next)/ }).first().click();
    await p.getByRole("heading", { name: "Word check" }).waitFor(); await accessible(p, "word check intro");
    await p.getByRole("button", { name: "Start" }).click();
    const words = (await row(r, "base-audio")).order as string[];
    equal([...words].sort(), course.entries.map((e) => e.id).sort(), "Every word is checked once");
    const meaning = (id: string) => course.entries.find((e) => e.id === id)!.meaning;
    const reveal = p.getByRole("button", { name: "Reveal", disabled: false });
    const cant = p.getByRole("button", { name: "I can’t tell", disabled: false }), field = p.getByRole("textbox"), sound = (id: string) => course.entries.find((e) => e.id === id)!.readings[0];
    await cant.waitFor(); await noAnswer(p, "word check", [meaning(words[0])]); await accessible(p, "word check"); await r.shot("word-type");
    await field.pressSequentially("ka"); equal(await field.inputValue(), "か", "Romaji becomes kana in the test"); await p.getByRole("button", { name: "Continue" }).click();
    await reveal.waitFor(); await noKanji(p, "word check after typing"); ok(!(await p.locator("body").innerText()).includes(meaning(words[0])), "Typing gives nothing away"); await accessible(p, "word check recall"); await r.shot("word-hidden");
    await p.getByRole("button", { name: "I don't know it" }).click();
    await p.getByText(`2 of ${words.length}`).waitFor(); await noAnswer(p, "word check after a miss", [meaning(words[0]), meaning(words[1])]);
    await cant.waitFor(); await field.fill(`${sound(words[1])}ん`); await p.keyboard.press("Enter");
    await reveal.dblclick(); await p.getByText(meaning(words[1]), { exact: true }).first().waitFor(); await p.waitForTimeout(500); await r.shot("word-revealed");
    equal(Object.keys((await row(r, "base-audio")).results).length, 1, "A double tap on Reveal grades nothing");
    await p.getByRole("button", { name: "Got it" }).click();
    await p.getByText(`3 of ${words.length}`).waitFor();
    // The half-finished test of an older version has no typed answers. It goes on where it was.
    await skipAhead(r, "base-audio", 1, { choice: 0 });
    p = await r.reopen();
    await p.getByRole("button", { name: /^Resume/ }).first().click();
    await p.getByRole("button", { name: `Resume at word ${words.length}` }).click();
    await p.getByRole("button", { name: "I can’t tell", disabled: false }).click();
    await p.getByRole("button", { name: "Reveal", disabled: false }).click(); await p.waitForTimeout(500); await p.getByRole("button", { name: "Missed" }).click();
    await p.getByRole("heading", { name: "Finished and saved" }).waitFor(); await r.shot("word-finished");
    const audio = await row(r, "base-audio");
    equal([Object.keys(audio.results).length, audio.results[words[0]], audio.results[words[1]]], [words.length, false, true], "Word results are saved");
    equal(audio.typed, { [words[0]]: "か", [words[1]]: `${sound(words[1])}ん`, [words.at(-1)!]: "" }, "What was typed is kept, apart from the result");

    /* Sound pairs: 160 trials in the held-out voice, no feedback. */
    await p.getByRole("button", { name: /^Next:/ }).click(); await p.getByRole("button", { name: "Start" }).click();
    const pair = p.getByRole("group", { name: "Which word did you hear?" }).getByRole("button");
    for (let i = 1; i <= 2; i++) {
      await p.getByText(`${i} of 160`).waitFor();
      await p.waitForFunction(() => document.querySelector('.choice[aria-disabled="false"]'));
      await noKanji(p, "pair test"); if (i === 1) { await accessible(p, "pair test"); await r.shot("pairs"); }
      await pair.first().click();
    }
    await p.getByText("3 of 160").waitFor();
    await skipAhead(r, "base-pairs", 1);
    p = await r.reopen();
    await p.getByRole("button", { name: /^Resume/ }).first().click(); await p.getByRole("button", { name: "Resume at trial 160" }).click();
    await p.waitForFunction(() => document.querySelector('.choice[aria-disabled="false"]'));
    await p.getByRole("group", { name: "Which word did you hear?" }).getByRole("button").last().click();
    await p.getByRole("heading", { name: "Finished and saved" }).waitFor();
    const d = (await disk(p))!;
    equal(Object.keys(d.assessments.find((a) => a.id === "base-pairs").results).length, 160, "160 trials are saved");
    ok(d.trials.length === 3 && d.trials.every((t) => t.heldOut && t.voice === "held"), "Test trials are stored with the held-out voice");

    /* Unseen dialogue: two listens with no text, ten questions, no transcript. */
    await p.getByRole("button", { name: /^Next:/ }).click(); await p.getByRole("button", { name: "Start" }).click();
    await p.getByRole("button", { name: "Play" }).click();
    await p.getByText("Playing", { exact: true }).waitFor(); await noAnswer(p, "unseen dialogue", course.tests.a.lines.map((l) => l.en)); await r.shot("dialogue-listen");
    await p.getByText("1 of 2 listens").waitFor({ timeout: 60_000 });
    p = await r.reopen();
    await p.getByRole("button", { name: /^Resume/ }).first().click(); await p.getByRole("button", { name: /^(Start|Resume)/ }).click();
    await p.getByRole("button", { name: "Play" }).click();
    await p.getByRole("button", { name: "Go to the questions", disabled: false }).click({ timeout: 60_000 });
    for (const [i, q] of course.tests.a.questions.entries()) {
      await p.getByRole("heading", { name: q.q }).waitFor(); if (!i) { await noKanji(p, "unseen questions"); await accessible(p, "unseen questions"); await r.shot("dialogue-question"); }
      await p.locator(".choice").nth(i < 7 ? q.answer : (q.answer + 1) % q.options.length).click();
      await p.getByRole("button", { name: i === 9 ? "Go on to the lines" : "Next question" }).click();
    }
    const lines = course.tests.a.lines;
    for (const [i, l] of lines.entries()) {
      await p.getByText(`${i + 1} of ${lines.length}`).waitFor(); const cannot = p.getByRole("button", { name: "I can’t tell", disabled: false }); await cannot.waitFor({ timeout: 30_000 });
      await noAnswer(p, `line ${i + 1}`, lines.map((x) => x.en)); if (!i) { await accessible(p, "type the lines"); await r.shot("dialogue-type"); }
      if (i === 3) { p = await r.reopen(); await p.getByRole("button", { name: /^Resume/ }).first().click(); await p.getByRole("button", { name: `Resume at line ${i + 1}` }).click(); await p.getByRole("button", { name: "I can’t tell", disabled: false }).waitFor({ timeout: 30_000 }); }
      if (i === 4) await p.getByRole("button", { name: "I can’t tell" }).click(); else { await p.getByRole("textbox").fill(l.kana); await p.getByRole("button", { name: "Continue" }).click(); }
    }
    await p.getByRole("heading", { name: "The tests in the app are finished" }).waitFor(); await r.shot("finished");
    const ta = await row(r, "base-dialogue");
    equal([Object.values(ta.results).filter(Boolean).length, !!ta.finishedAt], [7, true], "The dialogue score is saved, and typing does not change it");
    equal([Object.keys(ta.typed!).length, ta.typed!.line4], [lines.length, ""], "Every line is kept");
    await p.getByRole("button", { name: "Back to Today" }).click();
    await p.getByRole("button", { name: "Start session" }).waitFor(); await accessible(p, "today ready"); await r.shot("today-ready");
    equal(r.errors, [], "Page errors and accessibility findings");
  } catch (e) { await failure(r, e); } finally { await close(r); }
}
