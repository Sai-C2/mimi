/** The build must fail when an item has no second-model verdict, a verdict for older text, or an open "fix". */
import { beforeAll, describe, expect, it } from "vitest";
import type { Course } from "../../src/types.ts";
import { analyser, type Analyser } from "../../tools/content/analyse.ts";
import { buildCourse, contentHash } from "../../tools/content/build.ts";
import { checkCourse } from "../../tools/content/check.ts";
import { loadRefs } from "../../tools/content/refs-load.ts";
import { loadReviews, mergeReview, parseSheet, printPending, printSheet, sheetItems, textSha, type ReviewFile } from "../../tools/content/review.ts";

const { refs } = loadRefs();
let analyse: Analyser, content: Omit<Course, "contentVersion">, all: ReviewFile;
beforeAll(async () => {
  analyse = await analyser();
  content = await buildCourse();
  // An invented complete record, for these tests only.
  all = { reviewer: "Test reviewer", date: "2026-01-01", items: Object.fromEntries(sheetItems(content).map((i) => [i.id, { verdict: "ok" as const, note: "", textSha: textSha(i.text) }])) };
}, 60_000);

/** Change a copy of the record or of the course, build the word checks from it, and return the errors. */
async function errors(change: (r: ReviewFile) => void, edit?: (c: Course) => void): Promise<string[]> {
  const reviews = structuredClone(all);
  change(reviews);
  const c = { contentVersion: "", ...(await buildCourse(reviews)) };
  edit?.(c);
  c.contentVersion = `test-${contentHash(c)}`;
  return checkCourse(c, refs, { analyse, reviews }).errors;
}

describe("the second-model gate", () => {
  it("passes when every item has a verdict for its present text", async () => expect(await errors(() => {})).toEqual([]));
  it("fails on a missing verdict", async () => {
    expect(await errors((r) => { delete r.items["d1.line0"]; })).toEqual(["review d1.line0: not reviewed by a second model"]);
    expect((await errors((r) => { r.items = {}; })).length).toBe(sheetItems(content).length);
  });
  it("fails on a verdict for older text", async () => {
    expect(await errors((r) => { r.items["w034"]!.textSha = textSha("older text"); })).toEqual(["review w034: the text changed after the review"]);
    expect(await errors(() => {}, (c) => { c.dialogues[3]!.lines[6]!.en = "No. I run every morning."; })).toEqual(["review d4.line6: the text changed after the review"]);
    expect(await errors(() => {}, (c) => { c.pairs[0]!.b.meaning = "electric light"; })).toContain("review voicing-1: the text changed after the review");
  });
  it("fails on an open fix", async () => expect(await errors((r) => { r.items["d2.line4"] = { ...r.items["d2.line4"]!, verdict: "fix", note: "Unnatural." }; })).toEqual(["review d2.line4: the reviewer asks for a fix: Unnatural."]));
  it("lets a minor note pass only once it is settled", async () => {
    const minor = (resolution?: string) => errors((r) => { r.items["w033"] = { ...r.items["w033"]!, verdict: "minor", note: "Rare reading.", ...(resolution !== undefined && { resolution }) }; });
    expect((await minor()).join()).toContain("review w033: a minor note without a resolution");
    expect((await minor("ok")).join()).toContain("without a resolution");
    expect(await minor("kept: JMdict lists it, and it is never shown.")).toEqual([]);
  });
  it("does not accept the author as the reviewer, or records of items that do not exist", async () => {
    expect((await errors((r) => { r.reviewer = "Opus 5.6 (claude-opus-5-6)"; })).join()).toContain("cannot be the second reviewer");
    expect(await errors((r) => { r.items["w101"] = r.items["w001"]!; })).toEqual(["review w101: no such item in the course"]);
  });
  it("shows the true state on every word, and never claims a native speaker", async () => {
    const c = await buildCourse({ ...all, items: { ...all.items, w002: { ...all.items.w002!, textSha: "0" } } });
    expect(c.entries[0]!.checks["Second-model review"]).toEqual({ source: "Test reviewer, 2026-01-01: no problem found", passed: true });
    expect(c.entries[1]!.checks["Second-model review"]).toMatchObject({ passed: false, source: expect.stringContaining("Changed after the review") });
    for (const e of c.entries) expect(e.checks["Native speaker"]!.passed).toBe(false);
    expect((await errors(() => {}, (x) => { x.entries[0]!.checks["Second-model review"] = { source: "Looks fine", passed: true }; })).join()).toContain("does not say what the review record says");
    expect((await errors(() => {}, (x) => { x.entries[0]!.checks["Native speaker"]!.passed = true; })).join()).toContain("no native speaker has checked");
  });
});

describe("the sheet", () => {
  it("reads back to exactly the items that were printed", () => {
    const items = sheetItems(content), read = parseSheet(printSheet(content));
    expect([...read]).toEqual(items.map((i) => [i.id, i.text]));
  });
  it("lists only waiting items, with their hash", () => {
    const { w034: _, ...rest } = all.items, text = printPending(content, { ...all, items: rest });
    expect([...parseSheet(text).keys()]).toEqual(["w034"]);
    expect(text).toContain(`| w034 | ${all.items.w034!.textSha} |`);
    expect(printPending(content, all)).toContain("second reviewer: 0");
  });
  it("covers every record in the repository", () => expect(new Set(Object.keys(loadReviews()!.items))).toEqual(new Set(sheetItems(content).map((i) => i.id))));
});

describe("review:merge", () => {
  const verdict = (id: string, over = {}): ReviewFile => ({ reviewer: "Another model", date: "2026-02-02", items: { [id]: { verdict: "ok", note: "", textSha: all.items[id]!.textSha, ...over } } });
  it("replaces the record, names the new reviewer and forgets the old resolution", () => {
    const before = structuredClone(all);
    before.items.w034 = { verdict: "minor", note: "Old note.", textSha: "0", resolution: "applied: something was changed." };
    const after = mergeReview(before, verdict("w034"), content);
    expect(after.items.w034).toEqual({ verdict: "ok", note: "", textSha: all.items.w034!.textSha, reviewer: "Another model", date: "2026-02-02" });
    expect(after.items.w001).toEqual(all.items.w001);
  });
  it("refuses verdicts about other text, unknown items, empty notes and the author", () => {
    expect(() => mergeReview(all, verdict("w034", { textSha: "0" }), content)).toThrow("not that of the present text");
    expect(() => mergeReview(all, { ...verdict("w034"), items: { w999: all.items.w034! } }, content)).toThrow("no such item");
    expect(() => mergeReview(all, verdict("w034", { verdict: "fix" }), content)).toThrow("needs a note");
    expect(() => mergeReview(all, verdict("w034", { verdict: "good" }), content)).toThrow("must be ok, minor or fix");
    expect(() => mergeReview(all, { ...verdict("w034"), reviewer: "claude-opus-5-6" }, content)).toThrow("cannot be the second reviewer");
  });
});
