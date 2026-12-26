import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Course, Sentence } from "../../src/types.ts";
import { checkDictation, checkReading } from "../../src/lib/answer.ts";
import { dictationPool, nextDialogue, startSession } from "../../src/lib/session.ts";
import { testPlan } from "../../src/lib/pairs.ts";
import { baselineDone, emptyProgress } from "./fixtures.ts";

const file = new URL("../../public/course.json", import.meta.url);
/** The logic against the real course. Skipped until the course has been built. */
describe.skipIf(!existsSync(file))("the built course", () => {
  const course = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as Course : null!;
  const sentences = (): Sentence[] => [...course.dialogues.flatMap((d) => d.lines), ...course.entries.map((e) => e.example)];
  /** Writes は へ を the way they sound where the checker treats them as particles, which must still be accepted. */
  it("accepts every sentence as written, and with particles typed by ear", () => {
    for (const s of sentences()) {
      expect(checkDictation(s.kana, s.kana), s.kana).toMatchObject({ correct: true, message: "Right." });
      const heard = s.kana.replace(/は(?=[ 、。？！]|$)/g, "わ").replace(/へ(?=[ 、。？！]|$)/g, "え").replace(/を/g, "お");
      expect(checkDictation(heard, s.kana).correct, `${heard} for ${s.kana}`).toBe(true);
      expect(checkDictation(s.kana.replace(/[ 、。？！]/g, "").slice(0, -1), s.kana).correct, s.kana).toBe(false);
    }
  });
  it("accepts every reading and rejects it with the last mora missing", () => {
    for (const e of course.entries) for (const r of e.readings) {
      expect(checkReading(r, e.readings).correct, r).toBe(true);
      if (!e.readings.includes(r.slice(0, -1))) expect(checkReading(r.slice(0, -1), e.readings).correct, r).toBe(false);
    }
  });
  it("starts session 1 with words of dialogue 1 and a dictation that does not give the dialogue away", () => {
    const p = emptyProgress({ assessments: baselineDone() });
    const { active, newCards } = startSession(p, course, "2027-01-01", new Date(2027, 0, 1, 19));
    expect(newCards).toHaveLength(3);
    expect(newCards.every((c) => course.dialogues[0]!.lines.some((l) => l.tokens.some((t) => t.word === c.entryId)))).toBe(true);
    const lines = new Set(course.dialogues[0]!.lines.map((l) => l.kana));
    const pool = dictationPool(active, p, course, "ear2");
    expect(pool).toHaveLength(8);
    expect(pool.some((s) => lines.has(s.kana))).toBe(false);
    const fresh = new Set(newCards.map((c) => c.entryId));
    expect(course.entries.some((e) => !fresh.has(e.id) && e.example.tokens.some((t) => t.word && fresh.has(t.word)))).toBe(true); // the rule matters in the real course
    expect(pool.flatMap((s) => s.tokens).filter((t) => t.word && fresh.has(t.word))).toEqual([]);
    expect(nextDialogue(p, course)).toMatchObject({ dialogueId: "d1", day: "A" });
    expect(new Set(testPlan(course, 1)).size).toBe(160);
  });
});
