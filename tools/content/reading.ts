/**
 * Compares a stored kana reading with the reading a speech engine reports.
 * Pure, no imports, safe to use from any tool.
 *
 * What is treated as the same sound:
 *  - long vowels: えい/ええ/えー, おう/おお/おー, ああ/あー, いい/いー, うう/うー
 *  - particles: は said わ, へ said え, を said お. The rule only applies to hiragana at the end of a
 *    phrase (stored kana is spaced by phrase). Engine readings are katakana, so an engine that
 *    reads ハ for a particle, or ワ inside a word, still fails.
 *  - ぢ/じ and づ/ず
 *  - accent, pause and devoicing marks, spaces and punctuation, hiragana/katakana
 * Nothing else. A missing っ, ん, long vowel or voicing mark is a mismatch.
 */

const ROWS: Record<string, string> = {
  a: "アカガサザタダナハバパマヤラワァャヮヵ", i: "イキギシジチヂニヒビピミリヰィ", u: "ウクグスズツヅヌフブプムユルゥュヴ",
  e: "エケゲセゼテデネヘベペメレヱェヶ", o: "オコゴソゾトドノホボポモヨロヲォョ",
};
const VOWEL: Record<string, string> = {};
for (const [v, chars] of Object.entries(ROWS)) for (const c of chars) VOWEL[c] = v;

const toKatakana = (s: string) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

/** Hiragana words that end in は or へ as part of the word itself. */
const NOT_PARTICLE = new Set(["はは"]);

function particles(kana: string): string {
  return kana.replace(/[ぁ-ゖァ-ヺー]+/g, (phrase) => {
    if (phrase.length < 2 || NOT_PARTICLE.has(phrase)) return phrase;
    return phrase.replace(/へは$/, "えわ").replace(/は$/, "わ").replace(/へ$/, "え");
  });
}

type SegLike = { t: string; r?: string };
/** With the ruby segments at hand, only は/へ written as plain kana can be a particle. */
function fromSegs(segs: SegLike[]): string {
  const out: string[] = [];
  segs.forEach((s, i) => {
    if (s.r !== undefined) { out.push(toKatakana(s.r)); return; }
    const next = segs[i + 1];
    const atEnd = !next || !/^[ぁ-ゖァ-ヺー\u4e00-\u9fff々Ａ-Ｚ]/.test(next.t);
    const alone = s.t.length === 1 && (i === 0 || /[\s、。？！]$/.test(segs[i - 1]!.t));
    let t = s.t;
    // Inside one plain segment every phrase but the last is followed by punctuation or a space.
    if (!alone) t = t.replace(/(へは|は|へ)(?=[\s、。？！]|$)/g, (m, _g, at: number) => {
      if (at + m.length === t.length && !atEnd) return m;
      if (at === 0 && i === 0) return m;
      return m === "へは" ? "えわ" : m === "は" ? "わ" : "え";
    });
    out.push(t);
  });
  return out.join("");
}

/**
 * @param text    stored kana (hiragana with spaces between phrases) or an engine reading (katakana, AquesTalk marks allowed)
 * @param sentence optional ruby segments of the same sentence; used instead of the spacing to find particles
 */
export function normaliseReading(text: string, sentence?: { segs: SegLike[] } | SegLike[]): string {
  const segs = Array.isArray(sentence) ? sentence : sentence?.segs;
  const spoken = segs ? fromSegs(segs) : particles(text.normalize("NFKC"));
  const s = toKatakana(spoken.normalize("NFKC")).replace(/[^ァ-ヺー]/g, "").replace(/ヲ/g, "オ").replace(/ヂ/g, "ジ").replace(/ヅ/g, "ズ");
  let out = "", vowel = "";
  for (const c of s) {
    const long = c === "ー"
      || (c === "ア" && vowel === "a") || (c === "イ" && (vowel === "i" || vowel === "e"))
      || (c === "ウ" && (vowel === "u" || vowel === "o")) || (c === "エ" && vowel === "e") || (c === "オ" && vowel === "o");
    if (long && vowel) { out += "ー"; continue; }
    out += c;
    vowel = VOWEL[c] ?? "";
  }
  return out;
}

/** True when the engine says what the course stores. */
export function readingsMatch(stored: string, engine: string, sentence?: { segs: SegLike[] } | SegLike[]): boolean {
  const a = normaliseReading(stored, sentence);
  return a.length > 0 && a === normaliseReading(engine);
}
