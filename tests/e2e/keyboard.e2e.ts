/** Mimi's own keyboard, key by key: a word by ear in katakana, a sentence with a kanji suggestion, and the way to the phone's keyboard and back. */
import type { Page } from "playwright-core";
import { toRomaji } from "wanakana";
import { toKatakana } from "../../src/lib/composer.ts";
import { dictationPool } from "../../src/lib/session.ts";
import { loadCourse, played } from "./progress.ts";
import { asProgress, openWith, pickMeaning, press, stored, study } from "./learner.ts";
import { accessible, close, equal, failure, noAnswer, noKanji, ok } from "./harness.ts";

const HAN = /\p{Script=Han}/u;
/** Presses the keys for some kana, one at a time. */
export async function tapKana(p: Page, kana: string) {
  const key = (name: string) => p.locator(".keys").getByRole("button", { name, exact: true }).click();
  for (const part of kana.split(/([んー ])/)) {
    if (part === "ん") await key("n as its own sound"); else if (part === "ー") await key("long sound mark"); else if (part === " ") await key("space");
    else for (const k of toRomaji(part)) await key(k);
  }
}
const row = (p: Page) => p.locator(".suggestion > [lang=ja]").allTextContents();

export default async function keyboard() {
  const course = loadCourse(), r = await openWith("keyboard", await played(course, ["2027-01-11T20:00:00"]), { at: "2027-01-12T21:00:00" });
  try {
    await press(r.page, "Start session");
    await study(r, course, { at: (w) => (/Listen · /.test(w) ? "stop" : undefined) });
    let p = r.page; const field = () => p.getByRole("textbox");
    await p.getByRole("button", { name: "I can’t tell", disabled: false }).waitFor(); await noAnswer(p, "the keyboard before typing"); await accessible(p, "keyboard");
    equal([await field().getAttribute("inputmode"), await row(p)], ["none", []], "The phone's keyboard stays closed and nothing is suggested yet");
    const a = (await stored(p)).active!, id = (a.block === "reviews" ? a.reviews[a.reviewPos] : a.fresh[a.freshPos])!, word = course.entries.find((e) => id.startsWith(`${e.id}:`))!, kana = word.readings[0]!;
    equal(await p.locator(".key-row").allInnerTexts().then((x) => x.slice(0, 3).map((y) => y.replace(/\s/g, ""))), ["qwertyuiop", "asdfghjkl", "zxcvbnm"], "The letters stand where a phone has them");
    const wide = await p.locator(".key-row:not(.last) .key:not(.wide)").evaluateAll((k) => k.map((x) => x.getBoundingClientRect().width)); ok(Math.max(...wide) - Math.min(...wide) < 1, `Every letter key is equally wide: ${wide}`);
    await tapKana(p, kana); equal(await field().inputValue(), kana, "The keys write kana");
    equal(await row(p), [kana.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)), toKatakana(kana)], "Both kana are suggested"); await noKanji(p, "suggestions on a listening card"); await accessible(p, "suggestions"); await r.shot("word");
    await tapKana(p, "か"); await press(p, "Delete"); equal(await field().inputValue(), kana, "Delete removes one kana");
    await p.locator(".suggestion").nth(1).click(); equal(await field().inputValue(), toKatakana(kana), "Katakana is put in");
    await press(p, "Check"); await p.getByText("You heard every sound.").waitFor(); ok(!(await p.locator(".keys").count()), "The keyboard is gone after the answer");
    await pickMeaning(p, word); await press(p, "Continue"); await p.waitForTimeout(800);

    // The second session practises dictation with a dialogue that was read before.
    await study(r, course, { at: async (w) => (/Dictation · /.test(w) && (await stored(r.page)).active!.block === "practice" ? "stop" : undefined) });
    const d = await stored(p), s = dictationPool(d.active!, asProgress(d), course, "practice")[d.active!.practicePos]!; await noAnswer(p, "dictation before typing", [s.en]);
    const token = s.tokens.find((t) => HAN.test(t.segs[0]!.t))!, written = token.segs.map((x) => x.t).join(""), sound = token.segs.map((x) => x.r ?? x.t).join(""), [before, after] = [s.kana.slice(0, s.kana.indexOf(sound)), s.kana.slice(s.kana.indexOf(sound) + sound.length)];
    const plain = (x: string) => x.replace(/[、。？]/g, "");
    await tapKana(p, plain(before) + sound); ok((await row(p)).includes(written), `${written} is suggested for ${sound}: ${await row(p)}`);
    await p.locator(".suggestion", { hasText: written }).click(); ok((await field().inputValue()).endsWith(written), "The kanji is put in"); await r.page.waitForTimeout(300); await r.shot("sentence"); await accessible(p, "dictation keyboard");
    await tapKana(p, plain(after)); await press(p, "Check"); await p.getByRole("heading", { name: /^Every \w+ is right/ }).waitFor();
    await press(p, "Next sentence");

    await p.getByRole("button", { name: "Use the phone's keyboard" }).click(); await p.locator(".keys").waitFor({ state: "detached" });
    equal(await field().getAttribute("inputmode"), "text", "The phone's keyboard may open"); await accessible(p, "typing with the phone's keyboard"); await r.shot("phone");
    await p.waitForTimeout(400); equal((await stored(p)).meta.settings.keys, false, "The choice is stored");
    await r.reopen(); p = r.page; await press(p, "Settings"); const sw = p.getByRole("switch", { name: /Mimi's keyboard/ });
    equal(await sw.getAttribute("aria-checked"), "false", "Settings shows the choice"); await sw.click(); await p.locator('[role="switch"][aria-checked="false"]').waitFor({ state: "detached" }); await accessible(p, "settings");
    await press(p, "Today"); await press(p, "Resume session"); await p.locator(".keys").waitFor();
    equal(r.errors, [], "Page errors and accessibility findings");
  } catch (e) { await failure(r, e); } finally { await close(r); }
}
