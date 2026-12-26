/** Reads the authored files in content/source. No dictionary data here. */
import { DIALOGUES, TEST_DIALOGUES, type DialogueSource } from "../../content/source/dialogues.ts";
import { COUNTED_ROWS, NOTE_ROWS } from "../../content/source/notes.ts";
import { PAIR_FORMS, PAIR_ROWS } from "../../content/source/pairs.ts";
import { SAY_MODEL, WORD_ROWS } from "../../content/source/words.ts";
import type { Contrast, Seg } from "../../src/types.ts";

/** Latin letters are read aloud, so they carry a reading like kanji do. */
const LATIN: Record<string, string> = { "ＡＴＭ": "エーティーエム" };

/** "{海|うみ}で {泳|およ}ぎます。" -> segments, with " " between phrases. */
export function parseRuby(src: string): Seg[] {
  const out: Seg[] = [];
  const re = /\{([^|{}]+)\|([^|{}]+)\}|(ＡＴＭ)|( +)|([^{} ]+?(?=ＡＴＭ|[{ ]|$))/gy;
  let at = 0;
  for (let m; at < src.length && (m = re.exec(src)); at = re.lastIndex) {
    if (m[1]) out.push({ t: m[1], r: m[2]! });
    else if (m[3]) out.push({ t: m[3], r: LATIN[m[3]]! });
    else if (m[4]) out.push({ t: " " });
    else out.push({ t: m[5]! });
  }
  if (at !== src.length) throw new Error(`Cannot parse ruby at ${at}: ${src}`);
  return out;
}
export const segsJa = (segs: Seg[]) => segs.map((s) => s.t).join("").replace(/ /g, "");
export const segsKana = (segs: Seg[]) => segs.map((s) => s.r ?? s.t).join("").trim();

export type WordRow = { id: string; n: number; lesson: number; ruby: string; origin: "w" | "k" | "l"; glosses: string[]; active: boolean; example: string; en: string; context: string };
export function wordRows(src = WORD_ROWS): WordRow[] {
  return src.trim().split("\n").map((line) => {
    // The ruby markup also uses "|", so protect it before splitting.
    const cells = line.replace(/\{([^|{}]+)\|([^|{}]+)\}/g, "{$1\u0001$2}").split("|").map((c) => c.replace(/\u0001/g, "|"));
    if (cells.length !== 9) throw new Error(`Word row needs 9 cells, has ${cells.length}: ${line}`);
    const [id, lesson, ruby, origin, glosses, say, example, en, context] = cells as [string, string, string, string, string, string, string, string, string];
    return { id, n: Number(id.slice(1)), lesson: Number(lesson), ruby, origin: origin as WordRow["origin"], glosses: glosses.split(", "), active: say === "S", example, en, context };
  });
}

export type PairSide = { kana: string; base: string; written: string; baseMeaning: string; meaning: string; accent: number; form?: "te" | "ta" | "imp" };
export type PairRow = { id: string; contrast: Contrast; a: PairSide; b: PairSide };
export function pairRows(src = PAIR_ROWS): PairRow[] {
  const count: Record<string, number> = {};
  return src.trim().split("\n").map((line) => {
    const c = line.split("|");
    if (c.length !== 9) throw new Error(`Pair row needs 9 cells: ${line}`);
    const contrast = c[0] as Contrast;
    count[contrast] = (count[contrast] ?? 0) + 1;
    const side = (i: number): PairSide => {
      const kana = c[i]!, base = c[i + 1]!, baseMeaning = c[i + 2]!, f = PAIR_FORMS[kana];
      return { kana, base, written: f?.written ?? base, baseMeaning, meaning: f?.meaning ?? baseMeaning, accent: Number(c[i + 3]), ...(f && { form: f.form }) };
    };
    return { id: `${contrast}-${count[contrast]}`, contrast, a: side(1), b: side(5) };
  });
}

/** Fills the gap in a gap-fill sentence. */
export const fillGap = (g: { ja: string; gap: string }) => g.ja.replace("＿", g.gap);
export const sources = { dialogues: DIALOGUES, tests: TEST_DIALOGUES, sayModel: SAY_MODEL };
export type { DialogueSource };

export const hasKanji = (s: string) => /[\u3400-\u9fff々〆]/.test(s);

export type NoteRow = { written: string; reading: string; seq: number; glosses: string[]; /** Not on the open N5 list. */ offList: boolean };
export const noteRows = (src = NOTE_ROWS): NoteRow[] => src.trim().split("\n").map((line) => {
  const [written, reading, seq, gloss] = line.replace(/^\*/, "").split("|") as [string, string, string, string];
  return { written, reading, seq: Number(seq), glosses: gloss.split(/, (?=[^,])/), offList: line.startsWith("*") };
});
export const countedRows = () => COUNTED_ROWS.trim().split("\n").map((l) => { const [written, reading, meaning] = l.split("|") as [string, string, string]; return { written, reading, meaning }; });
