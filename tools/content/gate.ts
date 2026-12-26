/** Grammar and vocabulary gate: what does this sentence use, and is there anything the course does not allow? */
import type { Morph } from "./analyse.ts";
import type { GrammarTag } from "./grammar.ts";
import type { LexWord, Lexicon } from "./lexicon.ts";

export type WordUse = { /** character range in the unspaced sentence */ from: number; to: number; text: string; key: string; word: LexWord | { kind: "counted" } };
export type Analysis = { words: WordUse[]; tags: Set<GrammarTag>; problems: string[] };

const isSymbol = (m?: Morph) => !m || m.pos === "記号" || /^[、。？]$/.test(m.text);
const isNoun = (m?: Morph) => !!m && m.pos === "名詞" && !isSymbol(m);
const FUNCTION = new Set(["助詞", "助動詞"]);

export function analyseSentence(morphs: Morph[], lex: Lexicon): Analysis {
  const words: WordUse[] = [], tags = new Set<GrammarTag>(), problems: string[] = [];
  const bad = (what: string) => { problems.push(what); };
  /** Morphs already explained by a set phrase or a compound. */
  const used = new Set<number>();

  /* Vocabulary: longest match first, so 買い物 and ありがとうございます are one word. */
  for (let i = 0; i < morphs.length;) {
    const m = morphs[i]!;
    if (isSymbol(m)) { i++; continue; }
    let hit = false;
    // The いる of ている is grammar, not the word "to be somewhere".
    if (m.pos === "動詞" && m.pos1 === "非自立" && m.base === "いる") { i++; continue; }
    for (let n = Math.min(6, morphs.length - i); n >= 1 && !hit; n--) {
      const run = morphs.slice(i, i + n);
      if (run.some(isSymbol)) continue;
      const surface = run.map((x) => x.text).join("");
      const key = n === 1 && m.base !== "くださる" ? m.base : surface;
      const last = run[n - 1]!;
      const push = (k: string, word: WordUse["word"]) => { words.push({ from: m.at, to: last.at + last.text.length, text: surface, key: k, word }); hit = true; };
      if (lex.counted.has(surface)) { push(surface, { kind: "counted" }); tags.add("counter"); for (let k = i; k < i + n; k++) used.add(k); }
      else if (n === 1 && FUNCTION.has(m.pos) && m.text !== "じゃあ" && !(m.text === "ない" && morphs[i - 1]?.pos === "助詞")) break;
      else if (lex.words.has(key)) { push(key, lex.words.get(key)!); if (n > 1) for (let k = i; k < i + n; k++) used.add(k); }
      if (hit) i += n;
    }
    if (hit) continue;
    if (!FUNCTION.has(m.pos) && !(m.pos === "動詞" && m.pos1 !== "自立")) bad(`word not listed: ${m.text}${m.base !== m.text ? ` (${m.base})` : ""}`);
    i++;
  }

  /* Grammar: every morph must fit a known pattern. */
  morphs.forEach((m, i) => {
    const prev = morphs[i - 1], next = morphs[i + 1];
    if (m.text === "？") { let k = i - 1; while (k >= 0 && !isSymbol(morphs[k])) k--; if (prev?.text !== "か") tags.add("question without か"); return; }
    if (isSymbol(m)) return;
    if (used.has(i)) return;
    const here = `${prev?.text ?? ""}${m.text}${next && !isSymbol(next) ? next.text : ""}`;
    switch (m.pos) {
      case "名詞":
        if (next?.text === "。" && !["名詞-数"].includes(m.pos1)) tags.add("plain non-past");
        if (m.pos1 === "非自立" && m.text === "の") bad(`の as a noun: ${here}`);
        return;
      case "副詞": case "連体詞": case "接続詞": case "感動詞": case "フィラー": return;
      case "助詞": return particle(m, prev, next, here);
      case "助動詞": return auxiliary(m, i, prev, next, here);
      case "動詞": return verb(m, i, prev, next, here);
      case "形容詞": return adjective(m, prev, next, here);
      default: return bad(`${m.pos}: ${here}`);
    }
  });

  function particle(m: Morph, prev: Morph | undefined, next: Morph | undefined, here: string) {
    const p = m.text, kind = m.pos1;
    if (p === "じゃあ") return;
    if (prev?.pos === "動詞" && prev.form === "連用形" && p !== "て") return bad(`verb stem + ${p}: ${here}`);
    if (kind === "接続助詞") {
      if ((p === "て" || p === "で") && prev?.pos === "動詞") {
        if (next?.base === "くださる") return void tags.add("てください");
        if (next?.pos === "動詞" && next.pos1 === "非自立") return next.base === "いる" ? void tags.add("ている") : bad(`て + ${next.base}: ${here}`);
        if (isSymbol(next) && next?.text === "、") return void tags.add("て");
        return bad(`て: ${here}`);
      }
      return bad(`conjunction ${p}: ${here}`);
    }
    if (m.pos2 === "引用" && !isNoun(prev)) return bad(`quoting と: ${here}`);
    if (kind === "連体化" && p === "の") return void tags.add("の");
    if (kind === "係助詞" && (p === "は" || p === "も")) return void tags.add(p);
    if ((kind === "格助詞" || kind === "並立助詞") && ["を", "が", "と", "から", "まで", "に", "で", "へ"].includes(p)) {
      if (["動詞", "形容詞", "助動詞"].includes(prev?.pos ?? "")) return bad(`${p} after a clause: ${here}`);
      return void tags.add(p as GrammarTag);
    }
    if (kind === "副助詞" && p === "まで" && isNoun(prev)) return void tags.add("まで");
    if (p === "か" && kind.startsWith("副助詞／並立助詞／終助詞") && isSymbol(next)) return void tags.add("か");
    if (kind === "終助詞" && (p === "ね" || p === "よ" || p === "か")) return void tags.add(p);
    // て after an い-adjective or a noun, the nominal だ + と and the rest are all untaught.
    bad(`particle ${p}: ${here}`);
  }

  function auxiliary(m: Morph, i: number, prev: Morph | undefined, next: Morph | undefined, here: string) {
    const before = morphs[i - 2];
    switch (m.base) {
      case "です":
        if (m.form !== "基本形") return bad(`${m.text} is not taught: ${here}`);
        if (isNoun(prev) || prev?.pos === "副詞" || prev?.pos === "助詞" || (prev && used.has(i - 1))) return void tags.add("です");
        if (prev?.pos === "形容詞" && prev.form === "基本形") return void tags.add(prev.base === "いい" ? "いいですね" : "です");
        if (prev?.base === "ない" && before?.pos === "形容詞") return void tags.add("です");
        return bad(`です: ${here}`);
      case "ます":
        if (prev?.pos !== "動詞") return bad(`ます: ${here}`);
        if (m.form === "基本形" && m.text === "ます") return void tags.add("ます");
        if (m.text === "ませ" && next?.text === "ん" && next.pos === "助動詞") return void tags.add("ません");
        if (m.text === "まし" && next?.text === "た") return void tags.add("ました");
        return bad(`${m.text} is not taught: ${here}`);
      case "ん":
        return prev?.text === "ませ" && isEnd(next) ? undefined : bad(`ん: ${here}`);
      case "た":
        if (prev?.text === "まし") return isEnd(next) ? undefined : bad(`ました before more: ${here}`);
        if (!isEnd(next)) return bad(`past form before ${next!.text}: ${here}`);
        if (prev?.pos === "動詞" || prev?.pos === "形容詞" || (prev?.base === "ない" && prev.pos === "助動詞")) return void tags.add("plain past");
        return bad(`た: ${here}`);
      case "ない":
        if (prev?.pos === "形容詞" && prev.form === "連用テ接続" && m.form === "基本形") return void tags.add("くない");
        if (prev?.pos === "動詞" && prev.form === "未然形" && (m.form === "基本形" ? isEnd(next) : m.form === "連用タ接続" && next?.text === "た")) return void tags.add("plain negative");
        if (prev?.pos === "助詞" && ["は", "が", "も"].includes(prev.text) && m.form === "基本形" && isEnd(next)) return void tags.add("plain negative");
        return bad(`ない: ${here}`);
      case "だ":
        if (m.text === "な" && prev?.pos1 === "形容動詞語幹" && isNoun(next) && next?.pos1 !== "非自立") return void tags.add("な + noun");
        if (m.text === "だ" && isNoun(prev) && isEnd(next)) return void tags.add("だ");
        return bad(`${m.text}: ${here}`);
      default: return bad(`auxiliary ${m.base}: ${here}`);
    }
  }

  function verb(m: Morph, i: number, prev: Morph | undefined, next: Morph | undefined, here: string) {
    if (m.pos1 === "接尾") return bad(`verb ending ${m.base}: ${here}`);
    if (m.base === "くださる") {
      if (m.text !== "ください") return bad(`${m.text}: ${here}`);
      if (prev?.text === "て" || prev?.text === "で") return;
      return void tags.add("をください");
    }
    if (m.pos1 === "非自立" && !(m.base === "いる" && (prev?.text === "て" || prev?.text === "で"))) return bad(`helper verb ${m.base}: ${here}`);
    if (m.pos1 === "自立" && (m.base === "ある" || m.base === "いる")) {
      const clause = clauseBefore(i);
      if (m.base === "ある") tags.add("あります");
      else tags.add(clause.includes("が") ? "います" : "います (place)");
    }
    const f = m.form, n = next?.text;
    if (f === "連用形" && (next?.base === "ます" || n === "た" || n === "て")) return;
    if (f === "連用タ接続" && (n === "た" || n === "だ" || n === "て" || n === "で")) return;
    if (f === "未然形" && next?.base === "ない") return;
    if (f === "基本形") return isEnd(next) ? void tags.add("plain non-past") : bad(`plain verb before ${n}: ${here}`);
    bad(`verb form ${f} of ${m.base}: ${here}`);
  }

  function adjective(m: Morph, prev: Morph | undefined, next: Morph | undefined, here: string) {
    if (m.pos1 !== "自立") return bad(`adjective ending ${m.base}: ${here}`);
    if (m.form === "基本形") {
      if (m.base === "ない") return isEnd(next) && prev?.pos === "助詞" ? void tags.add("plain negative") : bad(`ない: ${here}`);
      if (isNoun(next)) return next!.pos1 === "非自立" ? bad(`adjective + ${next!.text}: ${here}`) : void tags.add("い + noun");
      if (next?.base === "です") return;
      if (isEnd(next)) return void tags.add("plain non-past");
    }
    if (m.form === "連用タ接続" && next?.text === "た") return;
    if (m.form === "連用テ接続" && next?.base === "ない" && next.pos === "助動詞") return;
    bad(`adjective form ${m.form} of ${m.base}: ${here}`);
  }
  /** End of a clause: punctuation, or よ, ね, か. */
  function isEnd(m?: Morph) { return isSymbol(m) || (m!.pos === "助詞" && ["よ", "ね", "か"].includes(m!.text) && m!.pos1 !== "接続助詞"); }
  function clauseBefore(i: number) { let k = i; while (k > 0 && !isSymbol(morphs[k - 1])) k--; return morphs.slice(k, i).map((x) => x.text); }
  return { words, tags, problems };
}
