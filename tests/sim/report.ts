import { existsSync, readFileSync } from "node:fs";
import type { Course } from "../../src/types.ts";
import { makeCourse } from "../lib/fixtures.ts";
import { simulate, type Result } from "./simulate.ts";

/** Prints simulated numbers next to the claims in spec section 3. Nothing here is tuned to match them. Run: npm run test:sim */
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const range = (xs: number[], digits = 0) => `${Math.min(...xs).toFixed(digits)} to ${Math.max(...xs).toFixed(digits)} (mean ${mean(xs).toFixed(1)})`;
const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
const window = (r: Result, from: number, to: number) => r.rows.filter((x) => x.n >= from && x.n <= to);
const problems: string[] = [];
const run = (plan: Parameters<typeof simulate>[0]) => { const r = simulate(plan); problems.push(...r.problems); return r; };

const file = new URL("../../public/course.json", import.meta.url);
const pilot: Course = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as Course : makeCourse();
console.log(`Pilot course: ${existsSync(file) ? "public/course.json" : "synthetic"}, ${pilot.entries.length} words, ${pilot.entries.filter((e) => e.hasKanji).length} with kanji, ${pilot.entries.filter((e) => e.active).length} active`);
for (const firstTry of [0.4, 0.55, 0.7]) for (const fresh of [15, 25, 35]) {
  const rs = seeds.map((seed) => run({ days: 14, course: pilot, seed, review: () => 8, fresh, firstTry }));
  console.log(`14 days, first tries ${Math.round(firstTry * 100)}% right, ${fresh} s per new prompt: words met ${range(rs.map((r) => r.wordsMet))}, new prompts ${range(rs.map((r) => window(r, 1, 14).reduce((a, x) => a + x.fresh, 0)))}, reviews on day 14 ${range(rs.map((r) => r.rows[13]!.reviews))}`);
}
// Listening cards are typed since 2026-12-26. How long that takes on a phone is a guess until real timings exist.
for (const [review, fresh] of [[14, 40], [18, 45]] as const) {
  const rs = [0.55, 0.7].flatMap((firstTry) => seeds.map((seed) => run({ days: 14, course: pilot, seed, review: () => review, fresh, firstTry })));
  console.log(`14 days with typing, ${review} s per review, ${fresh} s per new prompt: words met ${range(rs.map((r) => r.wordsMet))}`);
}
const missed = seeds.map((seed) => run({ days: 14, course: pilot, seed, review: () => 8, fresh: 25, firstTry: 0.55, away: (n) => n % 4 === 0 }));
console.log(`14 days with 3 missed (11 sessions), 55%, 25 s: words met ${range(missed.map((r) => r.wordsMet))}`);

const course = makeCourse({ words: 1500, dialogues: 40 });
for (const seconds of [8, 12, 15]) for (const firstTry of [0.4, 0.7]) {
  const rs = seeds.slice(0, 4).map((seed) => run({ days: 365, course, seed, review: () => seconds, fresh: 25, firstTry }));
  console.log(`365 days at ${seconds} s, first tries ${Math.round(firstTry * 100)}% right: words met ${range(rs.map((r) => r.wordsMet))}, reviews a day in the last month ${range(rs.map((r) => mean(window(r, 336, 365).map((x) => x.reviews))), 1)}, days with no new prompts ${range(rs.map((r) => window(r, 1, 365).filter((x) => x.limit === 0).length))}, longest session ${(Math.max(...rs.flatMap((r) => r.rows.map((x) => x.seconds))) / 60).toFixed(1)} min`);
}
for (const [seconds, firstTry] of [[8, 0.4], [8, 0.7], [12, 0.4], [12, 0.7]] as const) for (const at of [60, 180, 330]) {
  const rs = seeds.slice(0, 4).map((seed) => run({ days: at + 30, course, seed, review: () => seconds, fresh: 25, firstTry, away: (n) => n > at && n <= at + 7 }));
  const back = (r: Result) => r.rows.slice(at + 7);
  // Study days until a day ends with nothing left over, and until new prompts return.
  const cleared = rs.map((r) => back(r).findIndex((x) => x.leftover === 0) + 1), zero = rs.map((r) => back(r).filter((x) => x.limit === 0).length);
  console.log(`7 days away after day ${at}, ${seconds} s, ${Math.round(firstTry * 100)}%: due on return ${range(rs.map((r) => back(r)[0]!.due))}, cleared on study day ${range(cleared)}, days with no new prompts ${range(zero)}`);
}
console.log(problems.length ? `PROBLEMS:\n${problems.join("\n")}` : "No rule was broken in any run.");
if (problems.length) process.exitCode = 1;
