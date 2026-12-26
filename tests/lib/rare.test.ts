import { expect, it } from "vitest";
import { checkEntry } from "../../src/lib/answer.ts";

const entry = { readings: ["かるい"], typedOnly: ["かろい"] };
it("accepts a rare reading when typed", () => expect(checkEntry("karoi", entry).correct).toBe(true));
it("never corrects towards a rare reading", () => {
  const r = checkEntry("かろ", entry);
  expect(r.correct).toBe(false);
  expect(r.expected).toBe("かるい");
});
it("an entry without rare readings is unaffected", () => { expect(checkEntry("", { readings: ["あ"] }).correct).toBe(false); expect(checkEntry("あ", { readings: ["あ"] }).correct).toBe(true); });
