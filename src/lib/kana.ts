/** Kana helpers. The app converts romaji itself so the phone keyboard never offers kanji (spec section 3). */

const VOWELS = ["a", "i", "u", "e", "o"] as const;

/** Romaji to hiragana. Hepburn and the common keyboard spellings. Built once from rows of five. */
const ROMAJI: Map<string, string> = (() => {
  const m = new Map<string, string>();
  const row = (prefix: string, kana: string) => kana.split(" ").forEach((k, i) => { if (k !== "_") m.set(prefix + VOWELS[i], k); });
  row("", "あ い う え お"); row("k", "か き く け こ"); row("g", "が ぎ ぐ げ ご"); row("s", "さ し す せ そ"); row("z", "ざ じ ず ぜ ぞ");
  row("t", "た ち つ て と"); row("d", "だ ぢ づ で ど"); row("n", "な に ぬ ね の"); row("h", "は ひ ふ へ ほ"); row("b", "ば び ぶ べ ぼ");
  row("p", "ぱ ぴ ぷ ぺ ぽ"); row("m", "ま み む め も"); row("y", "や _ ゆ いぇ よ"); row("r", "ら り る れ ろ"); row("w", "わ うぃ _ うぇ を");
  row("f", "ふぁ ふぃ ふ ふぇ ふぉ"); row("v", "ゔぁ ゔぃ ゔ ゔぇ ゔぉ"); row("j", "じゃ じ じゅ じぇ じょ");
  row("sh", "しゃ し しゅ しぇ しょ"); row("ch", "ちゃ ち ちゅ ちぇ ちょ"); row("ts", "つぁ つぃ つ つぇ つぉ");
  row("th", "てゃ てぃ てゅ てぇ てょ"); row("dh", "でゃ でぃ でゅ でぇ でょ");
  row("x", "ぁ ぃ ぅ ぇ ぉ"); row("l", "ぁ ぃ ぅ ぇ ぉ"); row("xy", "ゃ _ ゅ _ ょ"); row("ly", "ゃ _ ゅ _ ょ");
  const i: Record<string, string> = { k: "き", g: "ぎ", s: "し", z: "じ", j: "じ", t: "ち", c: "ち", d: "ぢ", n: "に", h: "ひ", b: "び", p: "ぴ", m: "み", r: "り" };
  for (const [c, k] of Object.entries(i)) row(`${c}y`, `${k}ゃ _ ${k}ゅ ${k}ぇ ${k}ょ`);
  for (const p of ["xtu", "ltu", "xtsu", "ltsu"]) m.set(p, "っ");
  return m;
})();
const LONGEST = 4;
const isLatin = (c: string | undefined) => c !== undefined && c >= "a" && c <= "z";
const isVowel = (c: string | undefined) => c !== undefined && "aiueo".includes(c);

/** Katakana to hiragana. ー stays, because it is its own mora. */
export function toHiragana(s: string): string {
  return s.replace(/[\u30A1-\u30F6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/** Splits kana into morae. Small ゃゅょ and small vowels attach to the kana before. っ ん ー each count as one mora. */
export function morae(kana: string): string[] {
  const out: string[] = [];
  for (const c of kana) {
    if (/[ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ]/.test(c) && out.length > 0) out[out.length - 1] += c;
    else out.push(c);
  }
  return out;
}

/**
 * A long vowel typed with a length mark, as in ō or ô. The letters do not say whether the kana is おう or おお, so it is kept
 * apart from a typed ー, and the marking accepts either. It is the half-width bar, which looks the same and is not typed after hiragana.
 */
export const LONG = "\uFF70";

/** Full-width letters and half-width katakana to their usual form, straight apostrophes, one kind of hyphen, length marks to LONG. Kana is left alone. */
function widths(s: string): string {
  return s.replace(/[ぁ-ゖ]\uFF70|[Ａ-Ｚａ-ｚ＇]|[\uFF66-\uFF9F]+/g, (c) => (c[0]! <= "ゖ" ? c : c.normalize("NFKC")))
    .replace(/[āâīîūûēêōô]/gi, (c) => c.normalize("NFD")).replace(/[\u0302\u0304]/g, LONG).replace(/[’‘`]/g, "'").replace(/[-－−–—‐]/g, "ー").replace(/[A-Z]/g, (c) => c.toLowerCase());
}

/**
 * Converts what has been typed so far. Unfinished romaji (k, ny, a trailing n) stays latin until the next key.
 * "nn" gives ん and keeps the second n, so konnichiwa and the keyboard style konnnichiwa both give こんにちわ.
 */
export function liveKana(text: string): string {
  const s = widths(text);
  let out = "";
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (!isLatin(c)) { if (!(c === "'" && out.endsWith("ん"))) out += c; i += 1; continue; }
    const next = s[i + 1];
    if (c === "n" && !isVowel(next)) {
      if (next === "'") { if (!out.endsWith("ん")) out += "ん"; i += 2; continue; }
      if (next === undefined) { out += "n"; i += 1; continue; }
      if (next !== "y") {
        // After ん, this n was the keyboard habit of typing nn for one ん.
        if (!out.endsWith("ん")) out += "ん";
        i += 1; continue;
      }
    }
    let hit = "";
    for (let len = Math.min(LONGEST, s.length - i); len > 0 && !hit; len -= 1) if (ROMAJI.has(s.slice(i, i + len))) hit = s.slice(i, i + len);
    if (hit) { out += ROMAJI.get(hit)!; i += hit.length; continue; }
    // Double consonant, and the Hepburn "tch" as in matcha.
    if ((next === c && c !== "n") || (c === "t" && next === "c")) { out += "っ"; i += 1; continue; }
    // Older Hepburn m before b and p, as in shimbun.
    if (c === "m" && (next === "b" || next === "p")) { out += "ん"; i += 1; continue; }
    out += c; i += 1;
  }
  // The letters themselves are how most people write this word. The marking knows what they sound like.
  return out.replace(/あtm/g, "ATM");
}

/** What gets checked on submit: a trailing n becomes ん, widths are normalised and the ends are trimmed. */
export function finalKana(text: string): string {
  return liveKana(text).normalize("NFC").replace(/んn(?![a-z])/g, "ん").replace(/n(?![a-z])/g, "ん").trim();
}
export function hasKanji(s: string): boolean {
  return /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF々〆ヶ]/.test(s);
}

const VOWEL_ROWS: [string, string][] = [
  ["あ", "あかがさざただなはばぱまやらわゃぁゎ"], ["い", "いきぎしじちぢにひびぴみりぃ"], ["う", "うくぐすずつづぬふぶぷむゆるゅぅゔ"],
  ["え", "えけげせぜてでねへべぺめれぇ"], ["お", "おこごそぞとどのほぼぽもよろをょぉ"],
];
/** The vowel a mora ends in, or null for っ ん ー. */
export function vowelOf(mora: string): string | null {
  const last = toHiragana(mora).at(-1);
  return last ? VOWEL_ROWS.find(([, row]) => row.includes(last))?.[0] ?? null : null;
}
const PLAIN = "かきくけこさしすせそたちつてとはひふへほはひふへほ";
const MARKED = "がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ";
/** The kana without its voicing marks: が gives か, ぱ gives は. */
export function unvoiced(mora: string): string {
  return [...toHiragana(mora)].map((c) => { const i = MARKED.indexOf(c); return i < 0 ? c : PLAIN[i]!; }).join("");
}
