import { afterEach, describe, expect, it } from "vitest";
import { addDays, diffDays, nextRollover, noonUtc, studyDay } from "../../src/lib/days.ts";
import { applyGrade, dueList, isDue, newCard } from "../../src/lib/scheduler.ts";
import { entry } from "./fixtures.ts";

const home = process.env.TZ;
afterEach(() => { if (home === undefined) delete process.env.TZ; else process.env.TZ = home; });
const ZONES = ["Asia/Hong_Kong", "Asia/Tokyo", "America/Los_Angeles", "Europe/London", "Australia/Lord_Howe", "Pacific/Apia", "America/St_Johns", "UTC"];

describe.each(ZONES)("study days in %s", (zone) => {
  it("start at 4 a.m. local time on every day of the year, clock changes included", () => {
    process.env.TZ = zone;
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone); // The switch really took effect.
    for (let i = 0; i < 366; i += 1) {
      const day = addDays("2027-01-01", i);
      const [y, m, d] = day.split("-").map(Number) as [number, number, number];
      expect(studyDay(new Date(y, m - 1, d, 4, 0))).toBe(day);
      expect(studyDay(new Date(y, m - 1, d, 3, 59))).toBe(addDays(day, -1));
      expect(studyDay(new Date(y, m - 1, d, 23, 59))).toBe(day);
      const roll = nextRollover(new Date(y, m - 1, d, 21));
      expect([roll.getHours(), roll.getMinutes(), studyDay(roll)]).toEqual([4, 0, addDays(day, 1)]);
      expect(studyDay(new Date(roll.getTime() - 1))).toBe(day);
      expect(studyDay(nextRollover(new Date(y, m - 1, d, 2)))).toBe(day);
    }
  });
  it("shows a card due that day after studying at 9 p.m. and then at 7 a.m.", () => {
    process.env.TZ = zone;
    const evening = studyDay(new Date(2027, 2, 13, 21)), morning = studyDay(new Date(2027, 2, 14, 7));
    const card = applyGrade(newCard(entry("w1"), "ear", evening, ""), "again", evening);
    expect(card.dueDay).toBe(morning);
    expect(isDue(card, evening)).toBe(false);
    expect(isDue(card, morning)).toBe(true);
    expect(dueList([card], [], morning)).toHaveLength(1);
  });
});
it("keeps due dates when the time zone changes between two days", () => {
  process.env.TZ = "Asia/Hong_Kong";
  const before = studyDay(new Date(2027, 6, 1, 21));
  const card = applyGrade(newCard(entry("w1"), "ear", before, ""), "again", before);
  process.env.TZ = "America/Los_Angeles";
  // Landed after a flight, 7 a.m. on 2 July local time.
  const after = studyDay(new Date(2027, 6, 2, 7));
  expect([before, after, isDue(card, after)]).toEqual(["2027-07-01", "2027-07-02", true]);
});
it("does calendar arithmetic", () => {
  expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  expect(diffDays("2027-02-27", "2027-03-02")).toBe(3);
  expect(noonUtc("2027-01-01").toISOString()).toBe("2027-01-01T12:00:00.000Z");
  expect(() => addDays("today", 1)).toThrow();
});
