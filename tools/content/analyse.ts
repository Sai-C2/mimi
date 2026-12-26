/** kuromoji (IPADIC) as a tokeniser that knows nothing about how the sentences were authored. */
import kuromoji from "kuromoji";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { NAMES } from "../../content/source/notes.ts";

export type Morph = { text: string; at: number; base: string; pos: string; pos1: string; pos2: string; form: string; /** katakana, as pronounced */ sound: string | undefined };
export type Analyser = (ja: string) => Morph[];

/** Hiragana names look like verbs to the dictionary, so a known surname stands in for them. */
const KANA_NAMES = Object.keys(NAMES).filter((n) => /^[ぁ-ゖ]+$/.test(n));
const STAND_IN = "田中";

let ready: Promise<Analyser> | undefined;
export function analyser(): Promise<Analyser> {
  return (ready ??= new Promise((resolve, reject) => {
    const dicPath = join(dirname(createRequire(import.meta.url).resolve("kuromoji/package.json")), "dict");
    kuromoji.builder({ dicPath }).build((err, tk) => {
      if (err) return reject(err);
      resolve((ja) => {
        const names: string[] = [];
        let src = ja.replace(new RegExp(`(^|[、。？])(${KANA_NAMES.join("|")}|${STAND_IN})(?=[、。？はがもさで])`, "g"), (_, before: string, name: string) => (names.push(name), before + STAND_IN));
        src = src.replace(/[Ａ-Ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
        let at = 0;
        return tk.tokenize(src).map((t) => {
          const name = t.surface_form === STAND_IN && names.length ? names.shift()! : undefined;
          const text = name ?? t.surface_form;
          const m: Morph = {
            text: ja.slice(at, at + text.length), at, base: name ?? (t.basic_form === "*" ? ja.slice(at, at + text.length) : t.basic_form),
            pos: t.pos, pos1: t.pos_detail_1, pos2: t.pos_detail_2, form: t.conjugated_form, sound: name ? NAMES[name] : t.pronunciation,
          };
          at += text.length;
          return m;
        });
      });
    });
  }));
}
