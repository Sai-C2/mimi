import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { adopt, choose, EMPTY, erase, lexicon, spoken, suggest, toKatakana, type, type Draft, type Lexicon } from "../../src/lib/composer.ts";
import { finalKana, hasKanji, liveKana } from "../../src/lib/kana.ts";
import type { Course } from "../../src/types.ts";

const course = JSON.parse(readFileSync(new URL("../../public/course.json", import.meta.url), "utf8")) as Course;
const words: Lexicon = new Map([["うみ", ["海"]], ["いきます", ["行きます"]], ["き", ["木", "気"]]]);
const keys = (s: string, d: Draft = EMPTY) => [...s].reduce(type, d);
const pick = (d: Draft, kind: string, w?: Lexicon) => choose(d, suggest(d, w).find((s) => s.kind === kind)!);
const row = (d: Draft, w?: Lexicon) => suggest(d, w).map((s) => s.text);

describe("typing", () => {
  it("turns romaji into kana key by key, exactly as the phone's keyboard path does", () => {
    for (const s of ["yoyaku", "kitte", "shinnbunn", "matcha", "ko-hi-", "ryokou", "konnichiha"]) expect(keys(s.replace(/-/g, "ー")).text, s).toBe([...s].reduce((t, k) => liveKana(t + k), ""));
    expect(keys("kyo").text).toBe("きょ"); expect(keys("ky").text).toBe("ky");
  });
  it("has a key for ん, also after an n, and before a vowel", () => {
    expect(keys("kin").text).toBe("きn"); expect(type(keys("kin"), "ん").text).toBe("きん");
    expect(keys("en", type(keys("ki"), "ん")).text).toBe("きんえn");
  });
  it("turns one n into ん before another sound, a space or the end", () => {
    expect(keys("kinka").text).toBe("きんか"); expect(keys("kin ka").text).toBe("きん か"); expect(finalKana(keys("kin").text)).toBe("きん");
  });
  it("types and deletes in the middle and keeps the rest", () => {
    const d = adopt(keys("yoku"), "よく", 1), e = keys("ya", d);
    expect([e.text, e.caret]).toEqual(["よやく", 2]);
    expect([erase(e).text, erase(e).caret]).toEqual(["よく", 1]); expect(erase(EMPTY)).toEqual(EMPTY);
  });
});

describe("suggestions", () => {
  it("offers what was typed in both kana, right or wrong, and nothing before the first kana", () => {
    expect(row(EMPTY)).toEqual([]); expect(row(keys("k"))).toEqual([]);
    expect(row(keys("yoyakku"))).toEqual(["よやっく", "ヨヤック"]); expect(row(keys("obasan"))).toEqual(["おばさん", "オバサン"]);
  });
  it("shows no kanji unless the screen allows it", () => {
    for (const e of course.entries) expect(row(adopt(EMPTY, e.readings[0]!, e.readings[0]!.length)).some(hasKanji), e.written).toBe(false);
  });
  it("offers kanji for the last word of what was typed", () => {
    expect(row(keys("umi"), words)).toEqual(["海", "うみ", "ウミ"]); expect(row(keys("umiheikimasu"), words)).toEqual(["行きます", "うみへいきます", "ウミヘイキマス"]);
    expect(pick(keys("umiheikimasu"), "kanji", words).text).toBe("うみへ行きます");
  });
  it("puts a choice in place, lets it be changed, and starts a new word with the next key", () => {
    const a = pick(keys("resutoran"), "katakana"); expect(a.text).toBe("レストラン");
    expect(pick(a, "hiragana").text).toBe("れすとらん");
    const b = keys("de", a); expect(b.text).toBe("レストランで"); expect(row(b)).toEqual(["で", "デ"]);
    expect(pick(b, "katakana").text).toBe("レストランデ");
  });
  it("keeps typed hiragana apart after it was chosen, and after a space", () => {
    expect(row(keys("he", pick(keys("umi"), "hiragana")))).toEqual(["へ", "ヘ"]); expect(row(keys("umi he"))).toEqual(["へ", "ヘ"]);
  });
  it("turns a chosen kanji back into kana before it deletes", () => {
    const a = pick(keys("umi"), "kanji", words), b = erase(a);
    expect([a.text, b.text, erase(b).text]).toEqual(["海", "うみ", "う"]); expect(row(b, words)).toContain("海");
  });
  it("answers with the sounds that were typed, not with the kanji", () => {
    const a = pick(keys("umi"), "kanji", words), b = pick(keys("ikimasu", keys("he", a)), "kanji", words);
    expect(b.text).toBe("海へ行きます"); expect(spoken(b)).toBe("うみへいきます");
    expect(spoken(pick(keys("ki"), "kanji", words))).toBe("き"); expect(spoken(keys("umi"))).toBe("うみ");
  });
});

describe("the words of the course", () => {
  it("are found by their sound in the forms the sentences use", () => {
    const l = lexicon(course); expect(l.get("よやく")).toEqual(["予約"]); expect(l.get("いきます")).toEqual(["行きます"]);
    for (const [kana, written] of l) { expect(hasKanji(kana), kana).toBe(false); expect(written.every(hasKanji), kana).toBe(true); expect(written.length, kana).toBeLessThan(4); }
  });
  it("covers katakana without inventing a long vowel", () => expect(toKatakana("こおひいーゔ")).toBe("コオヒイーヴ"));
});
