import type { Day } from "../types.ts";

/**
 * Study days are local calendar days that start at 4 a.m. (spec section 3).
 * All arithmetic is done on calendar dates, never on elapsed milliseconds, so a 23 or 25 hour day cannot shift a card.
 */
export const DAY_START_HOUR = 4;

const pad = (n: number, width = 2) => String(n).padStart(width, "0");
const toUtc = (d: Day): number => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) throw new RangeError(`Not a study day: ${d}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
};
const fromUtc = (ms: number): Day => {
  const d = new Date(ms);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/** The study day that contains this moment, in the phone's current time zone. */
export function studyDay(at: Date): Day {
  const calendar = `${pad(at.getFullYear(), 4)}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
  return at.getHours() < DAY_START_HOUR ? addDays(calendar, -1) : calendar;
}
export function addDays(d: Day, n: number): Day {
  return fromUtc(toUtc(d) + n * 86_400_000);
}
/** Whole study days from a to b (b - a). */
export function diffDays(a: Day, b: Day): number {
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}
/** The next local 4 a.m. strictly after `at`. */
export function nextRollover(at: Date): Date {
  const plus = at.getHours() < DAY_START_HOUR ? 0 : 1;
  return new Date(at.getFullYear(), at.getMonth(), at.getDate() + plus, DAY_START_HOUR);
}
/** Noon UTC of a study day. The scheduler only ever sees these, so clock time and time zone never matter. */
export function noonUtc(d: Day): Date {
  return new Date(toUtc(d) + 43_200_000);
}
