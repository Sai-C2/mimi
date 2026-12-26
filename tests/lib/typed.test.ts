import { describe, expect, it } from "vitest";
import { checkDictation, checkReading } from "../../src/lib/answer.ts";
import { finalKana, hasKanji, liveKana, morae, toHiragana } from "../../src/lib/kana.ts";

const typeKeys = (keys: string) => [...keys].reduce((v, k) => liveKana(v + k), "");
const show = (r: { marks: { mora: string; kind: string }[] }) => r.marks.map((m) => (m.kind === "ok" ? m.mora : `[${m.kind} ${m.mora}]`)).join("");

describe("kana", () => {
  it.each([
    ["yoyakku", "よやっく"], ["konnichiwa", "こんにちわ"], ["konnnichiwa", "こんにちわ"], ["matcha", "まっちゃ"], ["maccha", "まっちゃ"], ["ko-hi-", "こーひー"],
    ["kin'en", "きんえん"], ["kinnenn", "きんねん"], ["honn", "ほん"], ["hon", "ほん"], ["sannka", "さんか"], ["sanka", "さんか"], ["shimbun", "しんぶん"], ["sinnbunn", "しんぶん"],
    ["Toukyou", "とうきょう"], ["jugyou", "じゅぎょう"], ["zyugyou", "じゅぎょう"], ["ryokou", "りょこう"], ["pa-thi-", "ぱーてぃー"], ["kixtte", "きxって"], ["kixtsute", "きって"],
    ["kitte", "きって"], ["ｋｉｔｔｅ", "きって"], ["ﾊﾞｽ", "バス"], ["okaasan", "おかあさん"], ["honwoyomu", "ほんをよむ"], ["konnya", "こんにゃ"], ["kon'ya", "こんや"], ["つくえ", "つくえ"], ["つｋｕえ", "つくえ"],
  ])("%s → %s, typed key by key and pasted", (keys, kana) => {
    expect(finalKana(typeKeys(keys))).toBe(kana);
    expect(finalKana(keys)).toBe(kana);
  });
  it("keeps unfinished romaji while typing", () => {
    expect(["k", "ky", "n", "ny", "よn", "sh"].map(liveKana)).toEqual(["k", "ky", "n", "ny", "よn", "sh"]);
  });
  it("splits morae and folds katakana", () => {
    expect(morae("しゅっちょう")).toEqual(["しゅ", "っ", "ちょ", "う"]);
    expect(morae("コーヒー")).toEqual(["コ", "ー", "ヒ", "ー"]);
    expect(toHiragana("コーヒーヴ")).toBe("こーひーゔ");
    expect([hasKanji("予約"), hasKanji("よやく"), hasKanji("人々")]).toEqual([true, false, true]);
  });
});

describe("checkReading", () => {
  it("marks the missing long vowel in おばあさん", () => {
    const r = checkReading("obasan", ["おばあさん"]);
    expect(r.correct).toBe(false);
    expect(show(r)).toBe("おば[missing あ]さん");
    expect(r.message).toBe("おばあさん has a long あ.");
  });
  it("marks the extra っ in よやっく", () => {
    const r = checkReading("yoyakku", ["よやく"]);
    expect(r.correct).toBe(false);
    expect(show(r)).toBe("よや[extra っ]く");
    expect(r.message).toBe("There is an extra small っ.");
  });
  it("accepts romaji, katakana, any listed reading", () => {
    for (const t of ["yoyaku", "ヨヤク", "よやく", " yo yaku ", "ＹＯＹＡＫＵ"]) expect(checkReading(t, ["よやく"]).correct, t).toBe(true);
    expect(checkReading("なに", ["なん", "なに"])).toMatchObject({ correct: true, expected: "なに" });
    expect(checkReading("hon", ["ほん"]).correct).toBe(true);
  });
  it.each([
    ["kite", "きって", "き[missing っ]て", "きって has a small っ after き."],
    ["kaisha", "がいしゃ", "[wrong か]いしゃ", "The sound is が, not か. Check the voicing mark."],
    ["ぱす", "ばす", "[wrong ぱ]す", "The sound is ば, not ぱ. Check the voicing mark."],
    ["gakko", "がっこう", "がっこ[missing う]", "がっこう has a long お, written う."],
    ["gakkoo", "がっこう", "がっこ[wrong お]", "Here the long sound is written う, not お."],
    ["おばーさん", "おばあさん", "おば[wrong ー]さん", "Here the long sound is written あ, not ー."],
    ["kaji", "かんじ", "か[missing ん]じ", "ん is missing after か."],
    ["ryoko", "りょこう", "りょこ[missing う]", "りょこう has a long お, written う."],
    ["riyokou", "りょこう", "[wrong り][extra よ]こう", "りょ has a small ょ. One more sound is different."],
    ["おばああさん", "おばあさん", "おばあ[extra あ]さん", "There is an extra あ. The vowel is short here."],
    ["bakk", "ばっく", "ばっ[wrong k]", "“k” is not finished kana. The sound is く."],
  ])("%s for %s", (typed, reading, marks, message) => {
    const r = checkReading(typed, [reading]);
    expect(r.correct).toBe(false);
    expect(show(r)).toBe(marks);
    expect(r.message).toBe(message);
  });
  it("handles nothing and kanji", () => {
    expect(checkReading("", ["よやく"])).toMatchObject({ correct: false, message: "Nothing was typed." });
    expect(checkReading("予約", ["よやく"])).toMatchObject({ correct: false, message: "Type the reading in kana, not kanji." });
  });
});

describe("checkDictation", () => {
  const s = "ともだちと うみへ いきます。";
  it("ignores spaces and punctuation and accepts the standard spelling", () => {
    expect(checkDictation("tomodachito umihe ikimasu", s)).toMatchObject({ correct: true, right: 12, total: 12, message: "Right." });
  });
  it("treats particle sounds as spelling", () => {
    const r = checkDictation("わたしわ ほんお よみます", "わたしは ほんを よみます。");
    expect(r).toMatchObject({ correct: true, right: r.total });
    expect(r.marks.filter((m) => m.kind === "spelling").map((m) => m.expected)).toEqual(["は", "を"]);
    expect(r.message).toBe("You heard it right. The particle that sounds like わ is written は.");
    expect(checkDictation("tomodachito umie ikimasu", s).correct).toBe(true);
    expect(checkDictation("がくせいでわありません", "がくせいではありません。").correct).toBe(true);
  });
  it("does not excuse わ for は inside a word", () => {
    expect(checkDictation("わなを かいます", "はなを かいます。").correct).toBe(false);
    expect(checkDictation("でんわで わなします", "でんわで はなします。").correct).toBe(false);
  });
  it("counts a real mishearing", () => {
    const r = checkDictation("ともたちと うみへ いきます", s);
    expect(r).toMatchObject({ correct: false, right: 11, total: 12, message: "The sound is だ, not た. Check the voicing mark." });
  });
  it("hears long vowels, whatever the spelling", () => {
    expect(checkDictation("こおひいを のみます", "コーヒーを のみます。").correct).toBe(true);
    expect(checkDictation("こひを のみます", "コーヒーを のみます。")).toMatchObject({ correct: false, message: "This sentence has a long お, written ー. One more sound is different." });
    expect(checkDictation("", s)).toMatchObject({ correct: false, right: 0, message: "Nothing was typed." });
  });
});
