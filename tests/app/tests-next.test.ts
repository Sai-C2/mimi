import { expect, test } from "vitest";
import { BASE_IN_APP, FINAL_TESTS, TESTS, TESTS_NEXT, minutesOf, testsNext } from "../../src/screens/today/shared.tsx";
import type { AssessmentId, Progress } from "../../src/types.ts";

const progress = (done: AssessmentId[] = []) => ({ sessions: [{ date: "2027-01-01" }], active: { day: "2027-01-14" }, assessments: done.map((id) => ({ id, finishedAt: "2027-01-15T12:00:00Z" })) }) as unknown as Progress;

test("the last study day announces the tests, the day before does not", () => {
  expect([testsNext(progress(), "2027-01-13"), testsNext(progress(), "2027-01-14"), testsNext(progress(), "2027-01-20")]).toEqual([false, true, true]);
  expect([testsNext(progress(["final-pairs"]), "2027-01-14"), testsNext(progress(FINAL_TESTS), "2027-01-14")]).toEqual([true, false]);
});
test("the totals are the sums of the parts", () => {
  expect(minutesOf(BASE_IN_APP)).toBe(TESTS["base-audio"].minutes + TESTS["base-pairs"].minutes + TESTS["base-dialogue"].minutes);
  expect(TESTS_NEXT).toContain(`about ${minutesOf(FINAL_TESTS)} minutes`);
});
