import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { optionOrder } from "../../src/lib/options.ts";
import type { Course, Dialogue } from "../../src/types.ts";

const course = JSON.parse(readFileSync("public/course.json", "utf8")) as Course;
/** Where the right answer stands on the screen. */
const places = (d: Dialogue) => d.questions.map((q, i) => optionOrder(`${d.id}/${i}`, q.options.length).indexOf(q.answer));
const counts = (x: number[]) => [0, 1, 2].map((p) => x.filter((y) => y === p).length);

describe("the order of the options", () => {
  it("shows every option once and stays the same after a resume", () => {
    expect([...optionOrder("ta/0", 3)].sort()).toEqual([0, 1, 2]);
    expect(optionOrder("ta/4", 3)).toEqual(optionOrder("ta/4", 3));
  });
  it("gives both unseen dialogues their own places, spread evenly", () => {
    const a = places(course.tests.a), b = places(course.tests.b);
    expect(a.filter((x, i) => x === b[i]).length).toBeLessThanOrEqual(3); // chance alone gives about 3 of 10
    for (const x of [a, b]) for (const n of counts(x)) { expect(n).toBeGreaterThanOrEqual(2); expect(n).toBeLessThanOrEqual(4); }
  });
  it("does not use each place exactly once in every lesson", () => {
    const lessons = course.dialogues.map(places);
    expect(lessons.some((x) => new Set(x).size < 3)).toBe(true);
    for (const n of counts(lessons.flat())) expect(n).toBeLessThanOrEqual(8);
  });
});
