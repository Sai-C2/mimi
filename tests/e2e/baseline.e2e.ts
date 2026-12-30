/** First launch from the Home Screen: download, sound check, then the baseline with interruptions. */
import { optionOrder } from "../../src/lib/options.ts";
import type { Course, Entry } from "../../src/types.ts";
import { accessible, close, disk, equal, failure, focusOrder, noAnswer, noKanji, ok, rig, seed } from "./harness.ts";
import { assessment as row, pickMeaning, skipAhead, verdict } from "./learner.ts";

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

    /* Word check: typed, then one of four meanings. Every answer is marked, the right meaning of a missed word is never pointed out, and a force close loses nothing. */
    await seed(p, { assessments: [{ id: "base-paper", startedAt: "2027-01-11T00:00:00Z", finishedAt: "2027-01-11T01:00:00Z", day: "2027-01-11", order: [], results: {} }] });
    p = await r.reopen();
    await p.getByRole("button", { name: /^(Start|Resume|Next)/ }).first().click();
    await p.getByRole("heading", { name: "Word check" }).waitFor(); await accessible(p, "word check intro");
    await p.getByRole("button", { name: "Start" }).click();
    const words = (await row(r, "base-audio")).order as string[];
    equal([...words].sort(), course.entries.map((e) => e.id).sort(), "Every word is checked once");
    const meaning = (id: string) => course.entries.find((e) => e.id === id)!.meaning;
    const word = (id: string): Entry => course.entries.find((e) => e.id === id)!, tones = () => p.locator(".meanings .choice").evaluateAll((x) => x.map((e) => (e as HTMLElement).dataset.tone ?? ""));
    const cantOn = (q: typeof p) => q.getByRole("button", { name: "I can’t tell", disabled: false }), field = (q: typeof p) => q.getByRole("textbox"), sound = (id: string) => word(id).readings[0]!;
    await cantOn(p).waitFor(); await noAnswer(p, "word check", [meaning(words[0])]); await accessible(p, "word check"); await r.shot("word-type");
    await field(p).pressSequentially("ka"); equal(await field(p).inputValue(), "か", "Romaji becomes kana in the test"); await p.getByRole("button", { name: "Check" }).click();
    await p.getByText("That's not quite what was said.").waitFor(); await noKanji(p, "word check after typing"); ok(!(await p.locator("body").innerText()).includes(sound(words[0]!)), "The right sounds are not shown"); equal(await tones(), ["", "", "", ""], "Nothing points to the meaning"); await accessible(p, "word check meaning"); await r.shot("word-meanings");
    // Closed before the meaning: the word comes back at its meaning, with what was typed.
    equal([(await row(r, "base-audio")).typed, (await row(r, "base-audio")).results], [{ [words[0]!]: "か" }, {}], "What was typed is stored before its verdict");
    p = await r.reopen(); await p.getByRole("button", { name: /^(Start|Resume)/ }).first().click(); await p.getByRole("button", { name: "Start", exact: true }).click(); await p.getByText("That's not quite what was said.").waitFor(); equal(await p.getByRole("textbox").count(), 0, "The word is not typed again");
    await p.getByRole("button", { name: "I don't know" }).click();
    await p.getByRole("heading", { name: "No problem." }).waitFor(); await p.getByText("This counts as a miss.").waitFor(); equal(await tones(), ["dim", "dim", "dim", "dim"], "Not knowing does not show the answer"); equal(Object.keys((await row(r, "base-audio")).results), [words[0]], "The answer is stored at once");
    await p.getByRole("button", { name: "Next word" }).click(); await p.getByText(`2 of ${words.length}`).waitFor(); await cantOn(p).waitFor(); await noAnswer(p, "word check after a miss", [meaning(words[0]), meaning(words[1])]);
    await cantOn(p).waitFor(); await field(p).fill(`${sound(words[1])}ん`); await p.keyboard.press("Enter");
    await pickMeaning(p, word(words[1]!)); equal(await verdict(p), true, "The right meaning is marked as right"); equal((await tones()).sort(), ["dim", "dim", "dim", "right"], "The chosen meaning is marked"); await p.waitForTimeout(400); await accessible(p, "word check, right"); await r.shot("word-right");
    // Closed with the verdict on screen: the answer is stored, so the next word comes.
    p = await r.reopen(); await p.getByRole("button", { name: /^Resume/ }).first().click(); await p.getByRole("button", { name: "Resume at word 3" }).click();
    await p.getByRole("button", { name: "I can’t tell", disabled: false }).click(); await pickMeaning(p, word(words[2]!), false);
    equal(await verdict(p), false, "Another meaning is marked as wrong"); equal((await tones()).sort(), ["dim", "dim", "dim", "wrong"], "The right meaning is not pointed out"); await p.waitForTimeout(400); await accessible(p, "word check, wrong"); await r.shot("word-wrong");
    await p.getByRole("button", { name: "Next word" }).click(); await p.getByText(`4 of ${words.length}`).waitFor();
    // The half-finished test of an older version has no typed answers. It goes on where it was.
    await skipAhead(r, "base-audio", 1, { choice: 0 });
    p = await r.reopen();
    await p.getByRole("button", { name: /^Resume/ }).first().click();
    await p.getByRole("button", { name: `Resume at word ${words.length}` }).click();
    await p.getByRole("button", { name: "I can’t tell", disabled: false }).click();
    await pickMeaning(p, word(words.at(-1)!), false); await p.getByRole("button", { name: "See the result" }).waitFor();
    // Closed after the last answer and before the end: nothing is asked again, and the test can still be closed.
    p = await r.reopen(); await p.getByRole("button", { name: /^Resume/ }).first().click(); await p.getByRole("heading", { name: "Every answer is saved" }).waitFor(); await accessible(p, "last step"); await p.locator(".screen-foot").getByRole("button").first().click();
    await p.getByRole("heading", { name: "Finished and saved" }).waitFor(); await r.shot("word-finished");
    const audio = await row(r, "base-audio");
    equal([Object.keys(audio.results).length, ...[0, 1, 2].map((n) => [audio.results[words[n]!], audio.choices![words[n]!]])], [words.length, [false, 0], [true, 2], [false, 1]], "Word results are saved");
    ok((await p.locator("body").innerText()).replace(/\s+/g, " ").includes(`1 of ${words.length}`), "The score is shown");
    equal(audio.typed, { [words[0]]: "か", [words[1]]: `${sound(words[1])}ん`, [words[2]]: "", [words.at(-1)!]: "" }, "What was typed is kept, apart from the result");

    /* Sound pairs: 160 trials in the held-out voice, each marked. */
    await p.getByRole("button", { name: /^Next:/ }).click(); await p.getByRole("button", { name: "Start" }).click();
    const pair = p.locator(".choice");
    for (let i = 1; i <= 2; i++) {
      await p.getByText(`${i} of 160`).waitFor();
      await p.waitForFunction(() => document.querySelector('.choice[aria-disabled="false"]'));
      await noKanji(p, "pair test"); if (i === 1) { await accessible(p, "pair test"); await r.shot("pairs"); }
      const key = (await row(r, "base-pairs")).order[i - 1]!; await pair.first().click();
      equal(await verdict(p), key.split("/")[1] === "a", `The answer to ${key} is marked`); if (i === 1) await r.shot("pairs-marked");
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
      await p.locator(".choice").nth(optionOrder(`ta/${i}`, q.options.length).indexOf(i < 7 ? q.answer : (q.answer + 1) % q.options.length)).click();
      await p.locator(".choice[data-tone]").first().waitFor();
      equal(await p.locator(".choice").evaluateAll((x) => x.map((e) => (e as HTMLElement).dataset.tone).sort().join()), i < 7 ? "dim,dim,right" : "dim,dim,wrong", "The chosen answer is marked, and the right one is not pointed out"); if (i === 6 || i === 7) await r.shot(`dialogue-${i === 6 ? "right" : "wrong"}`);
      await p.getByRole("button", { name: i === 9 ? "Go on to the lines" : "Next question" }).click();
    }
    const lines = course.tests.a.lines;
    for (const [i, l] of lines.entries()) {
      await p.getByText(`${i + 1} of ${lines.length}`).waitFor(); const cannot = p.getByRole("button", { name: "I can’t tell", disabled: false }); await cannot.waitFor({ timeout: 30_000 });
      await noAnswer(p, `line ${i + 1}`, lines.map((x) => x.en)); if (!i) { await accessible(p, "type the lines"); await r.shot("dialogue-type"); }
      if (i === 3) { p = await r.reopen(); await p.getByRole("button", { name: /^Resume/ }).first().click(); await p.getByRole("button", { name: `Resume at line ${i + 1}` }).click(); await p.getByRole("button", { name: "I can’t tell", disabled: false }).waitFor({ timeout: 30_000 }); }
      if (i === 4) await p.getByRole("button", { name: "I can’t tell" }).click(); else { await p.getByRole("textbox").fill(i === 5 ? l.kana.slice(0, 3) : l.kana); await p.getByRole("button", { name: "Check" }).click(); equal(await verdict(p), i !== 5, "The line is marked"); if (i === 5) { ok(!(await p.locator("body").innerText()).includes(l.kana), "The line itself stays hidden"); await accessible(p, "line, wrong"); await r.shot("line-wrong"); } }
      await p.getByRole("button", { name: i + 1 === lines.length ? "See the result" : "Next line" }).click();
    }
    await p.getByRole("heading", { name: "The tests in the app are finished" }).waitFor(); await accessible(p, "finished"); await r.shot("finished");
    { const text = await p.locator("main").innerText(); ok(course.tests.a.lines.every((l) => text.includes(l.en)) && course.tests.a.questions.every((q) => text.includes(q.options[q.answer]!)), "After the last test the conversation and the right answers can be read"); }
    const ta = await row(r, "base-dialogue");
    equal([Object.values(ta.results).filter(Boolean).length, !!ta.finishedAt], [7, true], "The dialogue score is saved, and typing does not change it");
    equal([Object.keys(ta.typed!).length, ta.typed!.line4], [lines.length, ""], "Every line is kept");
    await p.getByRole("button", { name: "Back to Today" }).click();
    await p.getByRole("button", { name: "Start session" }).waitFor(); await accessible(p, "today ready"); await r.shot("today-ready");
    equal(r.errors, [], "Page errors and accessibility findings");
  } catch (e) { await failure(r, e); } finally { await close(r); }
}
