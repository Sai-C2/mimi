import { describe, expect, it } from "vitest";
import { checkHeard, slips } from "../../src/lib/answer.ts";
import { heardWords } from "../../src/lib/measures.ts";
import { heardRow } from "../../src/lib/tally.ts";
import type { Card, Course, Review } from "../../src/types.ts";
import { emptyProgress } from "./fixtures.ts";

describe("a heard word, typed", () => {
  it.each([["yoyaku", "よやく"], ["ヨヤク", "よやく"], ["koohii", "コーヒー"], ["benkyoo", "べんきょう"], ["きれえ", "きれい"], ["ちづ", "ちず"], ["yuu", "いう"]])("%s is what %s sounds like", (typed, reading) => {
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
