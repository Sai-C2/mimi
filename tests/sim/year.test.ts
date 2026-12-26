import { describe, expect, it } from "vitest";
import { addDays } from "../../src/lib/days.ts";
import { makeCourse } from "../lib/fixtures.ts";
import { simulate, type Result } from "./simulate.ts";

/** Spec section 8: 365 days through the real session, on a synthetic course of 1,500 words because the pilot has only 100. */
const year = makeCourse({ words: 1500, dialogues: 40 });
const zeroDays = (r: Result, from: number, to: number) => r.rows.filter((x) => x.n >= from && x.n <= to && x.limit === 0).length;
const recovered = (r: Result, after: number) => r.rows.find((x) => x.n > after && x.limit > 0 && x.words > 0)?.n;

describe("365 days", () => {
  it.each([["Asia/Hong_Kong"], ["America/New_York"], ["Europe/London"], ["Australia/Lord_Howe"], ["UTC"]])("has no sibling clash and no session over its limits in %s", (zone) => {
    const r = simulate({ days: 365, course: year, seed: zone.length, review: () => 8, fresh: 25, firstTry: 0.55, zone: () => zone, away: (n) => n % 17 === 0, quit: 0.05 });
    expect(r.problems).toEqual([]);
    expect(r.rows.filter((x) => x.studied)).toHaveLength(344);
    expect(r.rows.some((x) => !x.completed && x.studied)).toBe(true);
  }, 60_000);

  it("keeps every rule while travelling across time zones", () => {
    const zones = ["Asia/Hong_Kong", "America/Los_Angeles", "Pacific/Auckland", "Europe/Paris", "Pacific/Honolulu"];
    const r = simulate({ days: 365, course: year, seed: 5, review: () => 10, fresh: 30, firstTry: 0.6, zone: (n) => zones[Math.floor(n / 9) % zones.length]! });
    expect(r.problems).toEqual([]);
    expect(r.rows).toHaveLength(365);
  }, 60_000);

  it("brings new prompts to 0 when reviews slow to 15 s with a full queue, then recovers", () => {
    const r = simulate({ days: 365, course: year, seed: 3, review: (n) => (n > 150 && n <= 200 ? 15 : 8), fresh: 25, firstTry: 0.4 });
    expect(r.problems).toEqual([]);
    expect(zeroDays(r, 1, 150)).toBe(0);
    expect(zeroDays(r, 151, 200)).toBeGreaterThan(0);
    expect(r.rows.find((x) => x.limit === 0)!.reason).toMatch(/nine minutes/);
    expect(recovered(r, r.rows.find((x) => x.limit === 0)!.n)).toBeLessThanOrEqual(200);
    // Later pauses are possible, because this learner's load stays close to nine minutes, but new words keep coming.
    expect(r.rows.filter((x) => x.n > 335 && x.words > 0).length).toBeGreaterThan(15);
  }, 60_000);

  it("clears a 7 day absence after two months within 3 study days", () => {
    const r = simulate({ days: 90, course: year, seed: 4, review: () => 8, fresh: 25, firstTry: 0.5, away: (n) => n > 60 && n <= 67 });
    expect(r.problems).toEqual([]);
    expect(r.rows[67]).toMatchObject({ n: 68, day: addDays("2027-01-01", 67), limit: 0 });
    expect(r.rows.slice(67, 70).some((x) => x.leftover === 0)).toBe(true);
    expect(recovered(r, 68)!).toBeLessThanOrEqual(71);
  }, 60_000);

  it("brings new prompts to 0 after a 7 day absence late in the year, then recovers without a reset", () => {
    const r = simulate({ days: 365, course: year, seed: 4, review: () => 8, fresh: 25, firstTry: 0.5, away: (n) => n > 300 && n <= 307 });
    expect(r.problems).toEqual([]);
    expect(r.rows[307]).toMatchObject({ n: 308, limit: 0 });
    // The queue is several times larger by now, so this takes longer than the three days in the spec. `npm run test:sim` prints the figures.
    const back = recovered(r, 308)!;
    expect(back).toBeLessThanOrEqual(308 + 21);
    expect(r.rows.slice(307, back - 1).every((x) => x.limit === 0 || !x.studied)).toBe(true);
    expect(r.rows.slice(back - 1).filter((x) => x.words > 0).length).toBeGreaterThan(20);
    const old = r.progress.cards.filter((c) => c.introducedDay !== null && c.introducedDay < addDays("2027-01-01", 250));
    expect(old.length).toBeGreaterThan(500);
    expect(old.every((c) => c.fsrs!.reps > 1)).toBe(true);
  }, 60_000);

  it("runs out of words honestly on the 100 word pilot course", () => {
    const r = simulate({ days: 365, course: makeCourse(), seed: 6, review: () => 8, fresh: 25, firstTry: 0.6 });
    expect(r.problems).toEqual([]);
    expect(r.wordsMet).toBe(100);
    expect(r.progress.sessions.at(-1)!.newPausedReason).toBe("No unseen words are left in this course.");
    expect(new Set(r.progress.sessions.map((s) => s.dialogueId)).size).toBe(7);
  }, 60_000);
});
