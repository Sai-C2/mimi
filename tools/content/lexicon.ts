/** The words a sentence may use, and where each is allowed from. */
import { COUNTERS, NAMES, NUMERALS, SET_PHRASES } from "../../content/source/notes.ts";
import { SPEC_EXCEPTIONS } from "../../content/source/words.ts";
import type { JmEntry, Refs } from "./refs-types.ts";
import { countedRows, noteRows, type NoteRow } from "./source.ts";

export type LexWord =
  | { kind: "course"; id: string }
  | { kind: "note"; note: NoteRow }
  | { kind: "n5"; written: string }
  | { kind: "name" };
export type Lexicon = {
  words: Map<string, LexWord>; /** longest key, in characters */ longest: number;
  /** Is this dictionary word on the open N5 list, under any spelling JMdict gives it? */ onN5(e: JmEntry): string | null;
  numerals: Set<string>; counters: Set<string>; counted: Map<string, { written: string; reading: string; meaning: string }>;
};

const clean = (s: string) => s.replace(/[～〜]/g, "").replace(/（.*?）|\(.*?\)/g, "").trim();
const split = (s: string) => s.split(/[;；]/).map(clean).filter(Boolean);

export function makeLexicon(refs: Refs, entries: { id: string; written: string }[]): Lexicon {
  const written = new Map<string, Set<string>>();
  for (const r of refs.n5) for (const w of split(r.written)) {
    const set = written.get(w) ?? written.set(w, new Set()).get(w)!;
    for (const k of split(r.reading)) set.add(k);
  }
  const onN5 = (e: JmEntry) => {
    for (const k of e.kanji) if (e.kana.some((r) => written.get(k.text)?.has(r.text))) return k.text;
    // A kana headword on the list counts only for words with no kanji on the list under that sound.
    for (const r of e.kana) if (written.get(r.text)?.has(r.text)) return r.text;
    return null;
  };
  const words = new Map<string, LexWord>();
  for (const w of written.keys()) words.set(w, { kind: "n5", written: w });
  for (const n of noteRows()) words.set(n.written, { kind: "note", note: n });
  for (const e of entries) words.set(e.written, { kind: "course", id: e.id });
  for (const n of Object.keys(NAMES)) words.set(n, { kind: "name" });
  return { words, longest: Math.max(...[...words.keys()].map((k) => k.length)), onN5, numerals: new Set(Object.keys(NUMERALS)), counters: new Set(Object.keys(COUNTERS)), counted: new Map(countedRows().map((c) => [c.written, c])) };
}
/** Why a word that is not on the N5 list may still be used. */
export const exceptionReason = (written: string): string | undefined => SPEC_EXCEPTIONS[written] ?? SET_PHRASES[written];
