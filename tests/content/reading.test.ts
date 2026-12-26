import { describe, expect, it } from "vitest";
import { normaliseReading, readingsMatch } from "../../tools/content/reading.ts";
import { allAudioItems } from "../../tools/content/sentences.ts";
import { parseRuby } from "../../tools/content/source.ts";

describe("stored reading against engine reading", () => {
  it.each([
    ["えいが", "エ'エガ"], ["えいが", "エイガ"], ["えいが", "エーガ"],
    ["こうばん", "コオバン"], ["コーヒー", "コオヒ'イ"], ["エーティーエム", "エエティイエ'ム"], ["おおきい", "オオキ'イ"], ["おばあさん", "オバ'アサン"],
    ["うみへ いきます。", "ウ'ミエ/イキマ'_ス"], ["わたしは はしります。", "ワタシワ/ハシリマ'_ス"], ["かばんを ください。", "カバンオ/クダサ'イ"],
    ["ははは いま、", "ハ'ハワ/イ'マ"], ["ははに いうね。", "ハ'ハニ/イウネ"], ["こんにちは", "コンニチワ'"], ["ちかくに", "チカ'_クニ"], ["つづく", "ツズク"],
  ])("%s = %s", (stored, engine) => expect(readingsMatch(stored, engine)).toBe(true));
  it.each([
    ["おばあさん", "オバサン"], ["きって", "キテ"], ["てんき", "デンキ"], ["しんどう", "シドウ"], ["わたしは はしる", "ワタシハ/ハシル"], ["はしる", "ワシル"],
    ["いえに います。", "ウチニイマス"], ["ここ", "コオコオ"], ["しちじ", "ナナジ"], ["", ""], ["えき", ""],
  ])("%s ≠ %s", (stored, engine) => expect(readingsMatch(stored, engine)).toBe(false));
  it("finds the same particles from the spacing and from the ruby", () => {
    expect(normaliseReading("", parseRuby("{母|はは}は {家|いえ}へ {帰|かえ}ります。"))).toBe(normaliseReading("ハハワイエエカエリマス"));
    expect(normaliseReading("", parseRuby("{部屋|へや}は {二階|にかい}です。"))).toBe(normaliseReading("ヘヤワニカイデス"));
  });
  it("every stored reading is kana", () => { for (const a of allAudioItems()) expect(a.kana, a.id).toMatch(/^[ぁ-ゖァ-ヺー 、。？]+$/); });
});
