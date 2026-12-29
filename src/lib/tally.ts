import type { CardType, Course, Progress } from "../types.ts";
import { heardWords } from "./measures.ts";

/** One line of a session's result, ready to print. */
export type TallyRow = { name: string; value: string; note?: string };
const KIND: Record<CardType, { name: string; did: string }> = { ear: { name: "Listening reviews", did: "understood" }, eye: { name: "Reading reviews", did: "typed right" }, /** Said aloud, but what Mimi marks is the typed word. */ say: { name: "Words for a sentence", did: "recalled" } };

/**
 * The cards of one session, for its summary and for Today afterwards. Listening, reading and speaking stay apart.
 * New prompts are counted as met, never as failures: nobody can know a word at its first showing.
 */
export function cardRows(p: Progress, s: { id: string; newLimit: number; newPausedReason?: string }): TallyRow[] {
  const mine = p.reviews.filter((r) => r.sessionId === s.id), type = new Map(p.cards.map((c) => [c.id, c.type]));
  const rows = (["ear", "eye", "say"] as const).flatMap((k): TallyRow[] => {
    const list = mine.filter((r) => !r.first && type.get(r.cardId) === k);
    return list.length ? [{ name: KIND[k].name, value: `${list.filter((r) => r.grade === "good").length} of ${list.length}`, note: KIND[k].did }] : [];
  });
  rows.push(s.newLimit > 0 ? { name: "New prompts", value: `${mine.filter((r) => r.first).length} of ${s.newLimit}`, note: "met" } : { name: "New prompts", value: "Paused", note: s.newPausedReason });
  return rows;
}
/** Words typed by ear in one session, new ones included. */
export function heardRow(p: Progress, course: Course, sessionId: string): TallyRow[] {
  const h = heardWords(p, course, sessionId);
  return h ? [{ name: "Words by ear", value: `${h.ratio.right} of ${h.ratio.of}`, note: "typed right" }] : [];
}
/** Practice trials between two moments. The tests are never mixed in. */
export function pairRow(p: Progress, from: string, to?: string): TallyRow[] {
  const list = p.trials.filter((t) => !t.heldOut && t.at >= from && (!to || t.at <= to));
  return list.length ? [{ name: "Minimal pairs", value: `${list.filter((t) => t.correct).length} of ${list.length}`, note: "heard right" }] : [];
}
