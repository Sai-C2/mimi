/** `npm run review:merge -- <file.json>`: adds a second reviewer's verdicts, then rebuilds the course, the sheet and the pending list. */
import { readFileSync, writeFileSync } from "node:fs";
import { buildCourse, writeCourse } from "./build.ts";
import { loadReviews, mergeReview, printReviews, REVIEWS, type ReviewFile } from "./review.ts";

const path = process.argv[2];
if (!path) { console.error("Usage: npm run review:merge -- <file.json>"); process.exit(1); }
const incoming = JSON.parse(readFileSync(path, "utf8")) as ReviewFile;
try {
  const merged = mergeReview(loadReviews() ?? { reviewer: incoming.reviewer, date: incoming.date, items: {} }, incoming, await buildCourse());
  writeFileSync(REVIEWS, printReviews(merged));
} catch (e) { console.error((e as Error).message); process.exit(1); }
const verdicts = Object.values(incoming.items).map((i) => i.verdict), count = (v: string) => verdicts.filter((x) => x === v).length;
console.log(`Merged ${verdicts.length} verdicts by ${incoming.reviewer}: ${count("ok")} ok, ${count("minor")} minor, ${count("fix")} fix`);
await writeCourse();
