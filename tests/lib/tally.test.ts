import { describe, expect, it } from "vitest";
import { cardRows, pairRow } from "../../src/lib/tally.ts";
import type { Card, Review, Trial } from "../../src/types.ts";
import { emptyProgress } from "./fixtures.ts";

const card = (id: string) => ({ id, type: id.split(":")[1] }) as Card;
const review = (cardId: string, grade: "good" | "again", first = false, sessionId = "s2") => ({ cardId, grade, first, sessionId }) as Review;

describe("a session's result", () => {
  const p = emptyProgress({
    cards: ["a:ear", "b:ear", "c:eye", "d:say", "n:ear", "m:ear"].map(card),
    reviews: [review("a:ear", "good"), review("b:ear", "again"), review("c:eye", "good"), review("d:say", "again"), review("n:ear", "again", true), review("m:ear", "again", true), review("a:ear", "again", false, "s1")],
  });
  it("keeps listening, reading and speaking apart and counts first showings as met", () => {
    expect(cardRows(p, { id: "s2", newLimit: 3 })).toEqual([
      { name: "Listening reviews", value: "1 of 2", note: "understood" }, { name: "Reading reviews", value: "1 of 1", note: "typed right" },
      { name: "Words for a sentence", value: "0 of 1", note: "recalled" }, { name: "New prompts", value: "2 of 3", note: "met" },
    ]);
  });
  it("says why there were no new prompts", () => {
    expect(cardRows(emptyProgress(), { id: "s9", newLimit: 0, newPausedReason: "Too many reviews." })).toEqual([{ name: "New prompts", value: "Paused", note: "Too many reviews." }]);
  });
  it("counts practice trials of that session only, never the tests", () => {
    const t = (at: string, correct: boolean, heldOut = false) => ({ at, correct, heldOut }) as Trial;
    const q = emptyProgress({ trials: [t("1", true), t("3", true), t("4", false), t("5", true, true), t("9", true)] });
    expect(pairRow(q, "2", "8")).toEqual([{ name: "Minimal pairs", value: "1 of 2", note: "heard right" }]);
    expect(pairRow(q, "91")).toEqual([]);
  });
});
