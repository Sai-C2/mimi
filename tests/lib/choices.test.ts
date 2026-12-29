import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { clash, meaningOptions, OPTIONS } from "../../src/lib/choices.ts";
import { checkMissing, missingWord } from "../../src/lib/missing.ts";
import type { Course } from "../../src/types.ts";

const course: Course = JSON.parse(readFileSync("public/course.json", "utf8")), entry = (w: string) => course.entries.find((e) => e.written === w)!;
const seeds = Array.from({ length: 25 }, (_, i) => `s${i}`);

describe("the choices for a meaning", () => {
  it("always hold the right word once and three words with other meanings", () => {
    for (const e of course.entries) for (const s of seeds) {
      const o = meaningOptions(course, e, s);
      expect(o.length).toBe(OPTIONS); expect(o.filter((x) => x.id === e.id).length).toBe(1);
      for (const a of o) for (const b of o) if (a !== b) expect(clash(a, b), `${a.meaning} / ${b.meaning}`).toBe(false);
    }
  });
  it("never offer a second right answer", () => {
    for (const [a, b] of [["ある", "いる"], ["大変", "難しい"], ["丈夫", "強い"], ["小さい", "少し"], ["食堂", "レストラン"]]) expect(clash(entry(a!), entry(b!)), `${a} ${b}`).toBe(true);
    for (const [a, b] of [["土曜日", "日曜日"], ["右", "左"], ["行く", "来る"], ["電車", "車"]]) expect(clash(entry(a!), entry(b!)), `${a} ${b}`).toBe(false);
  });
  it("are of the same kind as the word", () => {
    const kinds = ["土曜日", "日曜日", "毎朝", "今晩", "昨日", "毎日", "昼ご飯"], same = seeds.flatMap((s) => meaningOptions(course, entry("土曜日"), s)).filter((e) => kinds.includes(e.written)).length;
    expect(same / (seeds.length * OPTIONS)).toBeGreaterThan(0.85);
  });
  it("stay the same for one showing, and the right one has no favourite place", () => {
    const e = entry("海"), ids = (s: string) => meaningOptions(course, e, s).map((x) => x.id);
    expect(ids("a")).toEqual(ids("a")); expect(new Set(seeds.map((s) => ids(s).join())).size).toBeGreaterThan(20);
    const place = [0, 0, 0, 0]; for (const x of course.entries) for (const s of seeds) place[meaningOptions(course, x, `${x.id}.${s}`).indexOf(x)]! += 1;
    for (const n of place) expect(n / 2500).toBeGreaterThan(0.21);
  });
});

describe("the missing word of a speaking card", () => {
  it("is found once in every model sentence, and the parts make the sentence", () => {
    for (const e of course.entries.filter((x) => x.active)) {
      const m = e.say ?? e.example, g = missingWord(e, m);
      expect(m.tokens.filter((t) => t.word === e.id).length, e.written).toBe(1);
      expect([...g.before, ...g.word, ...g.after].map((s) => s.t).join("").replaceAll(" ", ""), e.written).toBe(m.ja.replaceAll(" ", ""));
      expect(checkMissing(g.sound, e, g.sound), e.written).toMatchObject({ correct: true }); expect(checkMissing(e.readings[0]!, e, g.sound).correct, e.written).toBe(true);
    }
  });
  it("accepts another form of the word and says which one the sentence has", () => {
    const swim = entry("泳ぐ"), wait = entry("待つ"), call = entry("電話");
    expect(checkMissing("およぐ", swim, "およぎます")).toMatchObject({ correct: true, form: "およぎます" });
    expect(checkMissing("まちます", wait, "まって")).toMatchObject({ correct: true, message: "Right word. In this sentence it is まって." });
    expect(checkMissing("denwa", call, "でんわして").correct).toBe(true);
    for (const w of ["勉強", "予約", "電話", "練習", "結婚"]) for (const end of ["suru", "shimasu", "shita", "shite", "shiteiru"]) expect(checkMissing(entry(w).readings[0]! + end, entry(w), "x").correct, `${w} ${end}`).toBe(true);
    for (const [w, typed] of [["分かる", "わかった"], ["泳ぐ", "およいで"], ["行く", "いった"], ["来る", "きた"], ["見る", "みました"], ["飲む", "のんだ"], ["待つ", "まって"], ["書く", "かいて"]]) expect(checkMissing(typed!, entry(w!), "x").correct, `${w} ${typed}`).toBe(true);
    expect(checkMissing("およぎます", swim, "およぎます").form).toBeUndefined();
  });
  it("rejects another word, an unfinished one and nothing", () => {
    const swim = entry("泳ぐ");
    for (const t of ["たべます", "およ", "およきます", ""]) expect(checkMissing(t, swim, "およぎます").correct, t).toBe(false);
    expect(checkMissing("たべます", swim, "およぎます").message).toBe("The word is およぎます."); expect(checkMissing("およきます", swim, "およぎます").message).toMatch(/ぎ/);
  });
});
