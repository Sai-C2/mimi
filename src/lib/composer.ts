import type { Course, Sentence } from "../types.ts";
import { finalKana, liveKana } from "./kana.ts";

/**
 * The text of a field while it is typed with Mimi's own keyboard, and what the suggestion row offers for it.
 * Everything here works on what was typed and never on the right answer, so a suggestion cannot say if a word was heard correctly.
 */
export type Kind = "hiragana" | "katakana" | "kanji";
export type Suggestion = { kind: Kind; text: string; /** Where in the typed kana it starts. Kanji replaces only the last word. */ from: number };
export type Draft = {
  text: string; caret: number;
  /** Nothing before this place belongs to the word being typed. */ floor: number;
  /** The word just chosen from the row, so that the choice can still be changed. */ picked: { at: number; kana: string; kind: Kind; text: string } | null;
  /** How each chosen kanji was typed. The check needs the sounds. */ sounds: Record<string, string>;
};
/** Written forms by how they sound. */
export type Lexicon = ReadonlyMap<string, readonly string[]>;
export const EMPTY: Draft = { text: "", caret: 0, floor: 0, picked: null, sounds: {} };

export const toKatakana = (s: string): string => s.replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

/** Start of the word before the caret: hiragana and unfinished romaji, back to anything else. */
function wordStart(d: Draft): number {
  let i = d.caret;
  while (i > d.floor && /[\u3041-\u3096ーa-z']/.test(d.text[i - 1]!)) i -= 1;
  return i;
}
const finalEnd = (s: string) => s.replace(/んn$|n$/, "ん");
const settled = (d: Draft, text: string, caret: number): Draft => ({ ...d, text, caret, floor: Math.min(d.floor, caret), picked: null });

/** One key: a letter, ん, ー or a space. */
export function type(d: Draft, key: string): Draft {
  const base = d.picked ? { ...d, floor: d.caret } : d;
  // "n" and then the ん key means one ん, not two.
  const before = key === "ん" && base.text[base.caret - 1] === "n" ? base.text.slice(0, base.caret - 1) : base.text.slice(0, base.caret);
  // A space ends the word, so an n before it is ん.
  const done = key === " " ? finalEnd(before) + key : liveKana(before + key);
  return settled(base, done + base.text.slice(base.caret), done.length);
}
/** Removes one character. A kanji just chosen turns back into its kana first, because half a word has no reading. */
export function erase(d: Draft): Draft {
  if (d.picked?.kind === "kanji") return choose(d, { kind: "hiragana", text: d.picked.kana, from: 0 }, true);
  if (!d.caret) return d;
  return settled(d, d.text.slice(0, d.caret - 1) + d.text.slice(d.caret), d.caret - 1);
}
/** The field was changed or the caret moved without this keyboard. */
export function adopt(d: Draft, text: string, caret: number): Draft {
  return text === d.text && caret === d.caret ? d : settled({ ...d, floor: text === d.text ? d.floor : Math.min(d.floor, caret) }, text, caret);
}

export function suggest(d: Draft, words?: Lexicon): Suggestion[] {
  const kana = d.picked?.kana ?? finalKana(d.text.slice(wordStart(d), d.caret));
  if (!/[\u3041-\u3096]/.test(kana)) return [];
  const out: Suggestion[] = [{ kind: "hiragana", text: kana, from: 0 }, { kind: "katakana", text: toKatakana(kana), from: 0 }];
  // The longest known word at the end of what was typed. It comes first, where a long sentence cannot push it off the screen.
  for (let from = 0; words && from < kana.length; from++) {
    const found = words.get(kana.slice(from));
    if (found) return [...found.slice(0, 3).map((text) => ({ kind: "kanji" as const, text, from })), ...out];
  }
  return out;
}
/** Puts a suggestion in place of the typed word. `open` leaves the word unfinished. */
export function choose(d: Draft, s: Suggestion, open = false): Draft {
  const at = d.picked ? d.picked.at : wordStart(d), end = d.picked ? at + d.picked.text.length : d.caret, kana = d.picked?.kana ?? finalKana(d.text.slice(at, end));
  const text = kana.slice(0, s.from) + s.text, caret = at + text.length;
  return {
    text: d.text.slice(0, at) + text + d.text.slice(end), caret, floor: Math.min(d.floor, at), picked: open ? null : { at, kana, kind: s.kind, text },
    sounds: s.kind === "kanji" ? { ...d.sounds, [s.text]: kana.slice(s.from) } : d.sounds,
  };
}
/** The text as it sounds: every kanji that came from the row goes back to the kana it was typed as. */
export function spoken(d: Draft): string {
  return Object.keys(d.sounds).sort((a, b) => b.length - a.length).reduce((t, k) => t.replaceAll(k, d.sounds[k]!), d.text);
}

/** Every word of the course that is written with kanji, in the forms its sentences use. */
export function lexicon(course: Course): Lexicon {
  const m = new Map<string, string[]>();
  const add = (written: string, kana: string) => { if (written === kana || !/\p{Script=Han}/u.test(written)) return; const l = m.get(kana) ?? []; if (!l.includes(written)) m.set(kana, [...l, written]); };
  const sentence = (s?: Sentence) => { for (const t of s?.tokens ?? []) add(t.segs.map((x) => x.t).join(""), t.segs.map((x) => x.r ?? x.t).join("")); };
  for (const e of course.entries) { if (e.readings[0]) add(e.written, e.readings[0]); sentence(e.example); sentence(e.say); }
  for (const d of course.dialogues) { d.lines.forEach(sentence); d.grammar?.examples.forEach(sentence); }
  return m;
}
