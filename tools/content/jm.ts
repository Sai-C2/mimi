/** Small helpers for reading the JMdict, KANJIDIC2 and CC-CEDICT excerpts. */
import type { CedictRef, JmEntry, KanjiRef } from "./refs-types.ts";

const toHira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
/** Hiragana and katakana count as the same reading. */
export const sameKana = (a: string, b: string) => toHira(a) === toHira(b);

/** JMdict puts usage hints in brackets: "restaurant (esp. Western-style)". The gloss is the part outside them. */
export const plainGloss = (g: string) => g.replace(/\s*\([^()]*\)/g, "").trim();
export const hasGloss = (sense: JmEntry["senses"][number], gloss: string) => sense.gloss.some((g) => g === gloss || plainGloss(g) === gloss);

const usable = (info: string[]) => !info.some((i) => /out-dated|irregular|obsolete/.test(i));
/** Current readings of a written form, main one first. */
export function readingsOf(e: JmEntry, written: string): string[] {
  const isKana = e.kana.some((k) => k.text === written);
  return e.kana.filter((k) => (isKana ? sameKana(k.text, written) : !k.noKanji && usable(k.info) && (k.onlyFor.length === 0 || k.onlyFor.includes(written)))).map((k) => k.text);
}
/** JMdict gives this reading no frequency mark: かろい for 軽い, まいちょう for 毎朝. Accepted when typed, never shown or played. */
export const isRareReading = (e: JmEntry, reading: string) => e.kana.some((k) => k.text === reading && k.common.length === 0);
export const writes = (e: JmEntry, written: string) => e.kanji.some((k) => k.text === written) || e.kana.some((k) => k.text === written);

/** JMdict part-of-speech text -> label shown in the app. Labels left empty are not shown. */
export const POS: Record<string, string> = {
  "noun (common) (futsuumeishi)": "noun", "pronoun": "pronoun", "adverb (fukushi)": "adverb", "adjective (keiyoushi)": "い-adjective",
  "adjectival nouns or quasi-adjectives (keiyodoshi)": "な-adjective", "noun or participle which takes the aux. verb suru": "する-verb",
  "Ichidan verb": "る-verb", "Kuru verb - special class": "irregular verb", "Godan verb with 'ru' ending (irregular verb)": "う-verb", "Godan verb - Iku/Yuku special class": "う-verb",
  "intransitive verb": "", "transitive verb": "", "auxiliary verb": "", "counter": "", "nouns which may take the genitive case particle 'no'": "",
};
export function posLabel(raw: string[]): string {
  const out = raw.map((p) => POS[p] ?? (/^Godan verb with/.test(p) ? "う-verb" : `? ${p}`)).filter(Boolean);
  return [...new Set(out)].join(", ");
}

/** Dictionary form -> ます form and て, た, command forms. Works on kana or kanji spelling. */
export function conjugate(plain: string, raw: string[]): { polite: string; te: string; ta: string; imp: string } | null {
  const stem = plain.slice(0, -1), end = plain.slice(-1);
  if (raw.includes("Ichidan verb")) return { polite: `${stem}ます`, te: `${stem}て`, ta: `${stem}た`, imp: `${stem}ろ` };
  if (raw.includes("Kuru verb - special class")) {
    const s = stem === "く" ? "き" : stem;
    return { polite: `${s}ます`, te: `${s}て`, ta: `${s}た`, imp: stem === "く" ? "こい" : `${s}い` };
  }
  if (!raw.some((p) => p.startsWith("Godan"))) return null;
  const i = "いきぎしちにびみり"["うくぐすつぬぶむる".indexOf(end)], e = "えけげせてねべめれ"["うくぐすつぬぶむる".indexOf(end)];
  if (!i || !e) return null;
  const iku = raw.includes("Godan verb - Iku/Yuku special class");
  const t = iku || "うつる".includes(end) ? "って" : "ぬぶむ".includes(end) ? "んで" : end === "く" ? "いて" : end === "ぐ" ? "いで" : "して";
  return { polite: `${stem}${i}ます`, te: stem + t, ta: stem + t.replace("て", "た").replace("で", "だ"), imp: stem + e };
}

/* ── Kanji readings inside a compound ── */
const VOICED: Record<string, string> = Object.fromEntries([..."かきくけこさしすせそたちつてとはひふへほ"].map((c, i) => [c, "がぎぐげござじずぜぞだぢづでどばびぶべぼ"[i]!]));
/** How one reading may sound inside a word: rendaku at the start, a small っ at the end. */
export function soundsInWord(reading: string, first: boolean, last: boolean): string[] {
  const r = toHira(reading), out = [r];
  if (!first && VOICED[r[0]!]) out.push(VOICED[r[0]!]! + r.slice(1));
  if (!first && "はひふへほ".includes(r[0]!)) out.push("ぱぴぷぺぽ"["はひふへほ".indexOf(r[0]!)]! + r.slice(1));
  if (!last && /[つちくき]$/.test(r) && r.length > 1) out.push(...out.map((x) => x.slice(0, -1) + "っ"));
  return out;
}
export const kunStems = (k: KanjiRef) => k.kun.map((x) => x.replace(/^-|-$/g, "").split(".")[0]!);

/* ── Pinyin ── */
const MARKS: Record<string, string> = { a: "āáǎà", e: "ēéěè", i: "īíǐì", o: "ōóǒò", u: "ūúǔù", "ü": "ǖǘǚǜ" };
/** "zhang4 fu5" -> "zhàng fu" */
export function toneMarks(numbered: string): string {
  return numbered.toLowerCase().replace(/u:/g, "ü").split(" ").map((syl) => {
    const m = /^([a-zü]+)([1-5])$/.exec(syl);
    if (!m) return syl;
    const [, s, n] = m as unknown as [string, string, string];
    if (n === "5") return s;
    const at = /[ae]/.test(s) ? s.search(/[ae]/) : s.includes("ou") ? s.indexOf("o") : Math.max(...[..."iouü"].map((v) => s.lastIndexOf(v)));
    return s.slice(0, at) + MARKS[s[at]!]![Number(n) - 1] + s.slice(at + 1);
  }).join(" ");
}
/** Every CC-CEDICT reading of a word, surname capitals ignored. */
export function mandarinReadings(cedict: CedictRef[], simp: string, trad: string): string[] {
  return [...new Set(cedict.filter((c) => c.simp === simp || c.trad === trad).map((c) => toneMarks(c.pinyin)))];
}
