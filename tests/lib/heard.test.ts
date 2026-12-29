import { describe, expect, it } from "vitest";
import { checkDictation, checkHeard, slips } from "../../src/lib/answer.ts";
import { heardWords, lineKey, typedLines, typedWords } from "../../src/lib/measures.ts";
import { heardRow } from "../../src/lib/tally.ts";
import type { Assessment, Card, Course, Dialogue, Review } from "../../src/types.ts";
import { emptyProgress } from "./fixtures.ts";

describe("a heard word, typed", () => {
  it.each([["yoyaku", "よやく"], ["ヨヤク", "よやく"], ["koohii", "コーヒー"], ["benkyoo", "べんきょう"], ["きれえ", "きれい"], ["ちづ", "ちず"], ["yuu", "いう"], ["atm", "エーティーエム"], ["ＡＴＭ", "エーティーエム"], ["eetiiemu", "エーティーエム"], ["e-ti-emu", "エーティーエム"], ["ええてぃいえむ", "エーティーエム"]])("%s is what %s sounds like", (typed, reading) => {
    expect(checkHeard(typed, reading).correct).toBe(true);
  });
  it.each([
    ["yoyakku", "よやく", ["sokuon"]], ["kekon", "けっこん", ["sokuon"]], ["kohi", "コーヒー", ["long"]], ["obaasan", "おばさん", ["long"]],
    ["tenki", "でんき", ["voicing"]], ["shibu", "しんぶ", ["nasal"]], ["hara", "はな", ["ra-na"]], ["umo", "うみ", ["other"]], ["kekō", "けっこん", undefined],
  ] as const)("%s for %s is wrong and says which sound", (typed, reading, kinds) => {
    const r = checkHeard(typed, reading);
    expect(r.correct).toBe(false);
    if (kinds) expect(slips(r.marks)).toEqual(kinds);
  });
  it("the letters ATM count inside a sentence, and only where they were said", () => {
    expect(checkDictation("chikakuniatmhaarimasuka", "ちかくに エーティーエムは ありますか。").correct).toBe(true);
    expect(checkHeard("e-ti-emu", "エーティーエム").message).toContain("type thi");
    expect(checkHeard("atm", "えき").correct).toBe(false);
  });
  it("a は at the end of a word is not a particle", () => expect(checkHeard("はわ", "はは").correct).toBe(false));
  it("names the word in its message", () => expect(checkHeard("kekon", "けっこん").message).toBe("けっこん has a small っ after け."));
});

describe("what typing shows", () => {
  const course = { entries: [{ id: "a", readings: ["けっこん"] }, { id: "b", readings: ["うみ", "かい"] }] } as Course;
  const review = (cardId: string, typed: string | undefined, sessionId = "s1") => ({ cardId, sessionId, grade: "good", ...(typed === undefined ? {} : { typed }) }) as Review;
  const cards = ["a:ear", "b:ear", "b:eye"].map((id) => ({ id, entryId: id[0], type: id.split(":")[1] })) as Card[];
  it("ignores answers from before typing existed, and reading cards", () => {
    expect(heardWords(emptyProgress({ cards, reviews: [review("a:ear", undefined), review("b:eye", "かい")] }), course)).toBeNull();
    expect(heardRow(emptyProgress({ cards, reviews: [review("a:ear", undefined)] }), course, "s1")).toEqual([]);
  });
  it("counts words, sounds and the ones nobody could tell", () => {
    const p = emptyProgress({ cards, reviews: [review("a:ear", "けこん"), review("b:ear", "うみ"), review("b:ear", ""), review("a:ear", "けっこん", "s2")] });
    expect(heardWords(p, course)).toEqual({ ratio: { right: 2, of: 4 }, slips: [{ slip: "sokuon", words: 1 }] });
    expect(heardRow(p, course, "s1")).toEqual([{ name: "Words by ear", value: "1 of 3", note: "typed right" }]);
  });
});

describe("what was typed in the tests", () => {
  const course = { entries: [{ id: "a", readings: ["けっこん"] }, { id: "b", readings: ["うみ"] }] } as Course;
  const test = (typed?: Record<string, string>, finishedAt: string | null = "2027-01-11T01:00:00Z") => ({ id: "base-audio", finishedAt, order: ["a", "b"], results: { a: true, b: true }, ...(typed ? { typed } : {}) }) as unknown as Assessment;
  it("counts only words that were typed, because the test had no typing at first", () => {
    expect(typedWords(test(), course)).toBeNull();
    expect(typedWords(test({ b: "うみ" }), course)).toEqual({ right: 1, of: 1 });
    expect(typedWords(test({ a: "けこん", b: "" }), course)).toEqual({ right: 0, of: 2 });
    expect(typedWords(test({ a: "けこん", b: "うみ" }), course, ["b"])).toEqual({ right: 1, of: 1 });
  });
  it("shows nothing before the test is finished", () => expect(typedWords(test({ b: "うみ" }, null), course)).toBeNull());
  it("counts the sounds of the dialogue lines, and an empty line as nothing heard", () => {
    const d = { lines: [{ kana: "うみへ いきます。" }, { kana: "いいね。" }] } as Dialogue;
    expect(typedLines(test(), d)).toBeNull();
    expect(typedLines(test({ [lineKey(0)]: "うみえいきます", [lineKey(1)]: "" }), d)).toEqual({ right: 7, of: 10 });
    expect(typedLines(test({ [lineKey(0)]: "うみえいきますああ", [lineKey(1)]: "いいね" }), d)).toEqual({ right: 8, of: 10 });
  });
});

it("ち for ティ passes, but never as if it were what was said", () => {
  for (const typed of ["e-ti-emu", "えーちーえむ"]) { const r = checkHeard(typed, "エーティーエム"); expect(r.correct).toBe(true); expect(r.message).toMatch(/^Close enough: here the sound is ティ, not ち/); }
  expect(checkHeard("e-thi-emu", "エーティーエム").message).toBe("Right.");
});
