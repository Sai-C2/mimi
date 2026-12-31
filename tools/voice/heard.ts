/** Compares what the speech recognisers wrote (tools/voice/listen.py) with the word that should be there. */
import SPELLED from "./spelled.json" with { type: "json" };

const VOWELS: [string, string][] = [["あ", "あかがさざただなはばぱまやらわゃ"], ["い", "いきぎしじちぢにひびぴみり"], ["う", "うくぐすずつづぬふぶぷむゆるゅ"], ["え", "えけげせぜてでねへべぺめれ"], ["お", "おこごそぞとどのほぼぽもよろをょ"]];
const vowel = (c: string | undefined) => VOWELS.find(([, row]) => c !== undefined && row.includes(c))?.[0];
const ALIKE: Record<string, string> = { を: "お", ぢ: "じ", づ: "ず" };
/** One spelling for each sound of a single word, long vowels as ー. The same as plain() in listen.py for pair words. は stays は: only as a particle is it said わ, and はら and わら are two words. */
export function plain(s: string): string {
  let out = "";
  for (let c of s.normalize("NFKC").replace(/[ァ-ヶ]/g, (k) => String.fromCharCode(k.charCodeAt(0) - 96)).replace(/[^ぁ-んー]/g, "")) {
    c = ALIKE[c] ?? c;
    const v = vowel([...out].findLast((x) => x !== "ー"));
    out += c === "ー" || (c === "う" && (v === "お" || v === "う")) || (c === "い" && (v === "え" || v === "い")) || ("あえお".includes(c) && v === c) ? "ー" : c;
  }
  return out;
}
/** How many letters have to change to turn one word into the other, long vowels included. */
export function apart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  [...a].forEach((x, i) => { const next = [i + 1]; [...b].forEach((y, j) => next.push(Math.min(row[j + 1]! + 1, next[j]! + 1, row[j]! + (x === y ? 0 : 1)))); row = next; });
  return row.at(-1)!;
}
export type Word = { kana: string; text: string };
/** Whether a transcript is this word: its kana, its kanji, or another word with exactly the same sound. */
export function wrote(transcript: string, { kana, text }: Word): boolean {
  const t = transcript.replace(/^[。 ]+|[。 ]+$/g, "");
  return t !== "" && ((/^[ぁ-んァ-ヶー 。]+$/.test(t) && plain(t) === plain(kana)) || t === text || ((SPELLED as Record<string, string[]>)[kana] ?? []).includes(t));
}
