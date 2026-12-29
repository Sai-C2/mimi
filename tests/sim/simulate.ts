import type { Course, Progress } from "../../src/types.ts";
import { addDays, studyDay } from "../../src/lib/days.ts";
import { dueList, heardOnDayZero, medianSeconds, newLimit, unseenWords } from "../../src/lib/scheduler.ts";
import { nextDialogue } from "../../src/lib/session.ts";
import { rng } from "../../src/lib/rng.ts";
import { baselineDone, emptyProgress } from "../lib/fixtures.ts";
import { playSession } from "../lib/driver.ts";

/** A learner studying day after day through the real session reducer. The clock is the local clock of the zone for that day. */
export type Plan = {
  days: number; course: Course; seed?: number;
  /** Median seconds per review on simulated day n. */ review: (n: number) => number;
  /** Median seconds per new prompt. */ fresh: number;
  /** Chance that the first try of a card is right. */ firstTry: number;
  away?: (n: number) => boolean; zone?: (n: number) => string; start?: string;
  /** Chance of leaving in the middle. */ quit?: number;
};
export type Row = {
  n: number; day: string; studied: boolean; due: number; limit: number; ceiling: number; reason?: string; median: number;
  reviews: number; fresh: number; words: number; unseen: number; leftover: number; seconds: number; reviewSeconds: number; newSeconds: number; completed: boolean;
};
export type Result = { rows: Row[]; progress: Progress; problems: string[]; wordsMet: number };

export function simulate(plan: Plan): Result {
  const { course } = plan, random = rng(plan.seed ?? 1), home = process.env.TZ;
  const spread = (median: number) => median * Math.exp((random() + random() + random() - 1.5) * 0.9);
  let p = emptyProgress({ assessments: baselineDone() });
  const rows: Row[] = [], problems: string[] = [];
  const start = plan.start ?? "2027-01-01";
  let words = 0;
  for (let n = 1; n <= plan.days; n += 1) {
    if (plan.zone) process.env.TZ = plan.zone(n);
    const [y, m, d] = addDays(start, n - 1).split("-").map(Number) as [number, number, number];
    // Anywhere from 5 a.m. to 3.30 a.m. the next night, which is still the same study day.
    const now = new Date(y, m - 1, d, 5, Math.floor(random() * 22.5 * 60));
    const day = studyDay(now), bad = (text: string) => problems.push(`day ${n} (${day}): ${text}`);
    if (day !== addDays(start, n - 1)) bad("the study day does not match the calendar plan");
    const due = dueList(p.cards, p.reviews, day).length, { limit, ceiling, reason } = newLimit(p, day), median = medianSeconds(p.reviews);
    const eligible = unseenWords(p, course, nextDialogue(p, course).dialogueId).length;
    const base = { n, day, due, limit, ceiling, ...(reason ? { reason } : {}), median, unseen: eligible };
    if (plan.away?.(n)) { rows.push({ ...base, studied: false, reviews: 0, fresh: 0, words: 0, leftover: due, seconds: 0, reviewSeconds: 0, newSeconds: 0, completed: false }); continue; }
    if ((due * median > 540) !== (limit === 0)) bad(`limit ${limit} with ${due} due at ${median} s`);
    if (limit > ceiling || limit > 7) bad(`limit ${limit} is above the ceiling ${ceiling}`);

    const leave = random() < (plan.quit ?? 0);
    const before = p;
    const r = playSession(p, course, day, now, {
      seconds: (_, phase) => spread(phase === "new" ? plan.fresh : plan.review(n)),
      grade: (c, predicted) => (random() < (c.introducedDay === null ? plan.firstTry : predicted) ? "good" : "again"),
      dialogueStep: 40 + random() * 160, practiceItem: 6 + random() * 6, ...(leave ? { quitAt: (s) => s.k === "dialogue" && s.step !== "listen1" } : {}),
    });
    p = r.progress;
    const s = r.session, block = Object.fromEntries(s.blocks.map((b) => [b.name, b.seconds])) as Record<string, number>;
    const seconds = s.blocks.reduce((a, b) => a + b.seconds, 0);
    const entries = r.shown.map((x) => x.card.entryId);
    if (new Set(entries).size !== entries.length) bad("two cards of one word");
    if (seconds > 1800) bad(`${seconds} s in total`);
    if (block.reviews! > 600 || block.new! > 240 || block.practice! > 360) bad(`a block ran over: ${JSON.stringify(block)}`);
    if (s.completed && block.dialogue! < 600) bad(`the dialogue had only ${block.dialogue} s`);
    if (r.shown.filter((x) => x.phase === "new").length > limit) bad("more new prompts than the limit");
    for (const x of r.shown) if (x.phase === "review" && x.card.dueDay! > day) bad(`${x.card.id} was shown early`);
    const cardDays = new Set(before.reviews.filter((x) => x.day === day).map((x) => x.cardId));
    if (cardDays.size) bad("a second session on one day");
    const heard = heardOnDayZero(p, course);
    if (r.shown.some((x) => x.phase === "new" && x.card.type === "ear" && heard.has(x.card.entryId))) bad("a word from day 0 was introduced");
    const newWords = r.shown.filter((x) => x.phase === "new" && x.card.type === "ear").length;
    if (limit > 0 && eligible > 0 && newWords === 0) bad("no new word");
    words += newWords;
    rows.push({ ...base, studied: true, reviews: r.shown.filter((x) => x.phase === "review").length, fresh: r.shown.filter((x) => x.phase === "new").length, words: newWords,
      leftover: dueList(p.cards, p.reviews, day).length, seconds, reviewSeconds: block.reviews!, newSeconds: block.new!, completed: s.completed });
  }
  if (new Set(p.reviews.map((x) => x.id)).size !== p.reviews.length) problems.push("a review id was used twice");
  if (plan.zone) { if (home === undefined) delete process.env.TZ; else process.env.TZ = home; }
  return { rows, progress: p, problems, wordsMet: words };
}
