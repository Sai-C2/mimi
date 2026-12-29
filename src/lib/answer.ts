import type { Contrast } from "../types.ts";
import { finalKana, morae, toHiragana, unvoiced, vowelOf } from "./kana.ts";

/** `mora` is what was typed. For "missing" it is the mora that should have been there. */
export type Mark = { mora: string; kind: "ok" | "wrong" | "missing" | "extra" | "spelling"; expected?: string };
type Same = (typed: string, at: number, typedBefore: string | undefined) => "ok" | "spelling" | null;

const hira = toHiragana;
const isSmallTsu = (m: string) => hira(m) === "っ";

/** Cheapest edit path over morae. Near misses (voicing, small ゃ) cost a little less, so they line up with the mora they were meant to be. */
function align(typed: string[], expected: string[], same: Same): { cost: number; marks: Mark[] } {
  const n = typed.length, m = expected.length;
  const cost: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const swap = (i: number, j: number): number => {
    const s = same(typed[i]!, j, typed[i - 1]);
    if (s) return s === "ok" ? 0 : 0.01;
    const a = hira(typed[i]!), b = hira(expected[j]!);
    if (unvoiced(a) === unvoiced(b)) return 0.8;
    if (a[0] === b[0]) return 0.9;
    return vowelOf(a) !== null && vowelOf(a) === vowelOf(b) ? 1 : 1.1;
  };
  for (let i = 0; i <= n; i += 1) for (let j = 0; j <= m; j += 1) {
    if (i === 0 || j === 0) { cost[i]![j] = i + j; continue; }
    cost[i]![j] = Math.min(cost[i - 1]![j - 1]! + swap(i - 1, j - 1), cost[i - 1]![j]! + 1, cost[i]![j - 1]! + 1);
  }
  const marks: Mark[] = [];
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  let i = n, j = m;
  while (i > 0 || j > 0) {
    const here = cost[i]![j]!;
    if (i > 0 && near(here, cost[i - 1]![j]! + 1)) { marks.push({ mora: typed[i - 1]!, kind: "extra" }); i -= 1; }
    else if (j > 0 && near(here, cost[i]![j - 1]! + 1)) { marks.push({ mora: expected[j - 1]!, kind: "missing", expected: expected[j - 1]! }); j -= 1; }
    else {
      const s = same(typed[i - 1]!, j - 1, typed[i - 2]);
      marks.push(s === "ok" ? { mora: typed[i - 1]!, kind: "ok" } : { mora: typed[i - 1]!, kind: s ?? "wrong", expected: expected[j - 1]! });
      i -= 1; j -= 1;
    }
  }
  return { cost: cost[n]![m]!, marks: marks.reverse() };
}

/** How a long vowel is described: "a long あ", "a long お, written う". null when `m` does not lengthen `before`. */
function longVowel(before: string | undefined, m: string): string | null {
  const v = before ? vowelOf(before) : null;
  const h = hira(m);
  if (!v) return null;
  if (h === "ー") return `a long ${v}, written ー`;
  if (h === v) return `a long ${v}`;
  if ((v === "お" && h === "う") || (v === "え" && h === "い")) return `a long ${v}, written ${h}`;
  return null;
}
/** The expected mora before position k, whatever the learner typed there. */
const before = (marks: Mark[], k: number): string | undefined => {
  for (let i = k - 1; i >= 0; i -= 1) if (marks[i]!.kind !== "extra") return marks[i]!.expected ?? marks[i]!.mora;
  return undefined;
};

/** Names one mistake in plain words. */
function explain(marks: Mark[], k: number, subject: string): string {
  const m = marks[k]!;
  const prev = before(marks, k);
  if (m.kind === "extra") {
    if (isSmallTsu(m.mora)) return "There is an extra small っ.";
    if (hira(m.mora) === "ん") return "There is an extra ん.";
    return longVowel(prev, m.mora) ? `There is an extra ${m.mora}. The vowel is short here.` : `There is an extra ${m.mora}.`;
  }
  const e = m.expected ?? "";
  if (m.kind === "missing") {
    const long = longVowel(prev, e);
    if (long) return `${subject} has ${long}.`;
    if (isSmallTsu(e)) return `${subject} has a small っ${prev ? ` after ${prev}` : ""}.`;
    return prev ? `${e} is missing after ${prev}.` : `${e} is missing at the start.`;
  }
  const t = hira(m.mora), x = hira(e);
  if (m.kind === "spelling") {
    if ((x === "は" && t === "わ") || (x === "へ" && t === "え") || (x === "を" && t === "お")) return `The particle that sounds like ${t} is written ${x}.`;
    return `It sounds the same, but here it is written ${e}, not ${m.mora}.`;
  }
  const long = longVowel(prev, e);
  if (long && (t === "ー" || (prev && vowelOf(prev) === vowelOf(t) && morae(t)[0]!.length === 1 && "あいうえお".includes(t)))) return `Here the long sound is written ${e}, not ${m.mora}.`;
  if (unvoiced(t) === unvoiced(x)) return `The sound is ${e}, not ${m.mora}. Check the voicing mark.`;
  if (x.length === 2 && t === x[0]) return `${e} has a small ${e[1]}.`;
  if (/[a-z]/i.test(t)) return `“${m.mora}” is not finished kana. The sound is ${e}.`;
  return `The sound is ${e}, not ${m.mora}.`;
}
function summary(marks: Mark[], subject: string): string {
  const bad = marks.flatMap((m, i) => (m.kind === "ok" || m.kind === "spelling" ? [] : [i]));
  if (bad.length === 0) return "";
  const first = explain(marks, bad[0]!, subject);
  const rest = bad.length - 1;
  return rest === 0 ? first : `${first} ${rest === 1 ? "One more sound is" : `${rest} more sounds are`} different.`;
}

/**
 * The `eye` card check: exact kana match against any listed reading, hiragana and katakana equal.
 * A missing long vowel, small っ or voicing mark is wrong (spec section 3).
 */
export function checkReading(typed: string, readings: string[]): { correct: boolean; typed: string; expected: string; marks: Mark[]; message: string } {
  const clean = finalKana(typed).replace(/\s+/g, "");
  const list = readings.length > 0 ? readings : [""];
  const mine = morae(clean);
  let best: { cost: number; marks: Mark[]; expected: string } | null = null;
  for (const reading of list) {
    const theirs = morae(reading.replace(/\s+/g, ""));
    const r = align(mine, theirs, (t, j) => (hira(t) === hira(theirs[j]!) ? "ok" : null));
    if (!best || r.cost < best.cost) best = { ...r, expected: reading };
  }
  const { marks, expected } = best!;
  const correct = clean !== "" && list.some((r) => hira(r.replace(/\s+/g, "")) === hira(clean));
  if (correct) return { correct, typed: clean, expected, marks, message: "Right." };
  const kanji = /[\u3400-\u9FFF]/.test(clean);
  return { correct, typed: clean, expected, marks, message: clean === "" ? "Nothing was typed." : kanji ? "Type the reading in kana, not kanji." : summary(marks, expected) };
}

const IGNORED = /[\p{P}\p{S}\p{Z}\s]/u;
/**
 * Morae of the expected sentence, with the particles marked. `kana` sentences keep spaces between phrases,
 * so a は or へ that closes a phrase is a particle. を always is. ではありません and ではない keep は inside the phrase.
 */
function expectedMorae(kana: string): { mora: string; particle: boolean }[] {
  const out: { mora: string; particle: boolean }[] = [];
  let phrase = "";
  const flush = () => {
    const ms = morae(phrase);
    ms.forEach((mora, i) => {
      const h = hira(mora);
      const rest = hira(ms.slice(i + 1).join(""));
      const closes = i > 0 && (rest === "" || (h === "は" && hira(ms[i - 1]!) === "で" && /^(あり|な[いかくけ])/.test(rest)));
      out.push({ mora, particle: h === "を" || ((h === "は" || h === "へ") && closes) });
    });
    phrase = "";
  };
  for (const c of kana.normalize("NFC")) { if (IGNORED.test(c)) flush(); else phrase += c; }
  flush();
  return out;
}
/** Same sound, different standard spelling. The ear was right, so it is shown but not counted against the learner. */
function sameSound(t: string, e: string, particle: boolean, expectedBefore: string | undefined, typedBefore: string | undefined): boolean {
  if (particle && ((e === "は" && t === "わ") || (e === "へ" && t === "え") || (e === "を" && t === "お"))) return true;
  const homophone = (a: string, b: string) => [["じ", "ぢ"], ["ず", "づ"]].some(([x, y]) => a.replace(x!, y!) === b || b.replace(x!, y!) === a);
  if (homophone(t, e)) return true;
  // The Roman letters "ti" give ち, and a learner has no way to know that ティ is typed "thi".
  if ((e === "てぃ" && t === "ち") || (e === "でぃ" && t === "ぢ")) return true;
  return typedBefore !== undefined && expectedBefore !== undefined && vowelOf(typedBefore) === vowelOf(expectedBefore)
    && longVowel(expectedBefore, e) !== null && longVowel(typedBefore, t) !== null;
}

type Heard = { correct: boolean; typed: string; right: number; total: number; marks: Mark[]; message: string };
/** Dictation, compared mora by mora. `right` counts morae heard correctly, including ones with a different spelling. */
export const checkDictation = (typed: string, expectedKana: string): Heard => compareSound(typed, expectedMorae(expectedKana), "This sentence");
/** One heard word, typed. It judges the ear, so another spelling of the same sound is right. A single word has no particles. 言う is written いう and said ゆう. */
export const checkHeard = (typed: string, reading: string): Heard => compareSound(reading === "いう" && hira(finalKana(typed).trim()) === "ゆう" ? reading : typed, morae(reading.replace(/\s+/g, "")).map((mora) => ({ mora, particle: false })), reading);

/** How the letters are said. */
const ATM = "エーティーエム";
function compareSound(typed: string, theirs: { mora: string; particle: boolean }[], subject: string): Heard {
  const clean = [...finalKana(typed)].filter((c) => !IGNORED.test(c)).join("");
  const mine = morae(clean.replace("ATM", ATM));
  const { marks } = align(mine, theirs.map((x) => x.mora), (t, j, tb) => {
    const e = theirs[j]!;
    if (hira(t) === hira(e.mora)) return "ok";
    return sameSound(hira(t), hira(e.mora), e.particle, theirs[j - 1]?.mora, tb) ? "spelling" : null;
  });
  const right = marks.filter((m) => m.kind === "ok" || m.kind === "spelling").length;
  const correct = mine.length > 0 && marks.every((m) => m.kind === "ok" || m.kind === "spelling");
  const spelling = marks.findIndex((m) => m.kind === "spelling");
  const message = mine.length === 0 ? "Nothing was typed." : !correct ? summary(marks, subject) : spelling >= 0 ? `You heard it right. ${explain(marks, spelling, subject)}` : "Right.";
  return { correct, typed: clean, right, total: theirs.length, marks, message };
}

/** Which kinds of sound were misheard, each once. They are the five contrasts of the minimal pairs, or "other". */
export type Slip = Contrast | "other";
export function slips(marks: Mark[]): Slip[] {
  const row = (k: string) => "らりるれろ".includes(k[0]!) ? "r" : "なにぬねの".includes(k[0]!) ? "n" : "";
  const out = new Set<Slip>();
  marks.forEach((m, k) => {
    if (m.kind === "ok" || m.kind === "spelling") return;
    const t = hira(m.mora), e = hira(m.expected ?? ""), one = m.kind === "wrong" ? null : t;
    const long = (x: string) => longVowel(before(marks, k), x) !== null;
    if (t === "っ" || e === "っ") out.add("sokuon");
    else if (t === "ん" || e === "ん") out.add("nasal");
    else if (one !== null) out.add(long(one) ? "long" : "other");
    else if (unvoiced(t) === unvoiced(e)) out.add("voicing");
    else if (row(t) && row(e) && row(t) !== row(e) && vowelOf(t) === vowelOf(e)) out.add("ra-na");
    else out.add("other");
  });
  return [...out];
}

/** Rare dictionary readings count as right when typed, but a correction never shows one. */
export function checkEntry(typed: string, entry: { readings: string[]; typedOnly?: string[] }): ReturnType<typeof checkReading> {
  const rare = checkReading(typed, entry.typedOnly ?? []);
  return rare.correct ? rare : checkReading(typed, entry.readings);
}
