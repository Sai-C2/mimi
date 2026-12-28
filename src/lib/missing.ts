import type { Entry, Seg, Sentence } from "../types.ts";
import { checkHeard } from "./answer.ts";

const kana = (segs: Seg[]) => segs.map((s) => s.r ?? s.t).join("");
/** A speaking card's model sentence with its word taken out. `word` is the form that belongs there: およぎます for 泳ぐ. */
export type Missing = { before: Seg[]; word: Seg[]; after: Seg[]; sound: string };
export function missingWord(entry: Entry, model: Sentence): Missing {
  const at = model.tokens.findIndex((t) => t.word === entry.id);
  if (at < 0) return { before: [], word: entry.segs, after: [], sound: entry.readings[0]! };
  const part = (from: number, to?: number) => model.tokens.slice(from, to).flatMap((t) => t.segs), word = part(at, at + 1);
  return { before: part(0, at), word, after: part(at + 1), sound: kana(word) };
}

/** 泳ぎます is およぎます, because 泳ぐ is およぐ: both keep the same stem. */
function polite(entry: Entry): string[] {
  const { forms, written, readings } = entry;
  if (!forms) return [];
  let same = 0;
  while (same < written.length && written[same] === forms.polite[same]) same += 1;
  const ending = written.length - same;
  return readings.map((r) => r.slice(0, r.length - ending) + forms.polite.slice(same));
}
/**
 * The typed word against the gap. Another form of the same word is right too, because the card asks whether the word came to mind:
 * およぐ for およぎます, でんわ for でんわして. `form` then says which form the sentence has.
 */
export function checkMissing(typed: string, entry: Entry, sound: string): ReturnType<typeof checkHeard> & { form?: string } {
  const exact = checkHeard(typed, sound);
  if (exact.correct) return exact;
  for (const other of [...entry.readings, ...(entry.typedOnly ?? []), ...polite(entry)]) {
    const r = checkHeard(typed, other);
    if (r.correct) return { ...r, message: `Right word. In this sentence it is ${sound}.`, form: sound };
  }
  // One slip is worth naming. With more, it was another word, so the word itself helps more than a list of sounds.
  const bad = exact.marks.filter((m) => m.kind !== "ok" && m.kind !== "spelling").length;
  return bad > 1 ? { ...exact, message: `The word is ${sound}.` } : exact;
}
