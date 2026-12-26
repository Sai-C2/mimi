/**
 * Spec section 5: every sentence is "checked by script, then reviewed by a second model".
 * The second model reads content/reviews/sheet.md. Its verdicts live in content/reviews/second-model.json, one per item,
 * each tied to the exact text it judged by a SHA-256. Edit an item afterwards and its record is stale until it is judged again.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import type { Course, Dialogue, Entry, EntryCheck, Pair } from "../../src/types.ts";

export type Verdict = "ok" | "minor" | "fix";
export type ReviewItem = {
  verdict: Verdict; note: string; /** SHA-256 of the item's text in the sheet that was judged. */ textSha: string;
  /** What was done about a "minor" note: "applied: …" or "kept: …", with the reason. Written by the author of the course. */ resolution?: string;
  /** Only when they differ from the values at the top of the file. */ reviewer?: string; date?: string;
};
export type ReviewFile = { reviewer: string; date: string; sheetSha256?: string; sheetCommit?: string; items: Record<string, ReviewItem> };
export type SheetItem = { id: string; text: string };

export const REVIEWS = new URL("../../content/reviews/second-model.json", import.meta.url);
export const loadReviews = (): ReviewFile | undefined => (existsSync(REVIEWS) ? (JSON.parse(readFileSync(REVIEWS, "utf8")) as ReviewFile) : undefined);
export const textSha = (text: string) => createHash("sha256").update(text).digest("hex");

/* ── The sheet ── */
export function entryText(e: Entry): string {
  const zh = e.chinese;
  return [
    `## ${e.id} ${e.written} (${[...e.readings, ...(e.typedOnly ?? [])].join("/")}) lesson ${e.lesson} ${e.origin}${e.loanFrom ? `:${e.loanFrom}` : ""} pos=${e.pos}`,
    `meaning: ${e.meaning}`,
    ...(e.forms ? [`forms: ${e.forms.polite} / ${e.forms.plain}`] : []),
    `example: ${e.example.ja} | ${e.example.kana} | ${e.example.en}`,
    `speaking prompt: ${e.context}${e.active ? " [used as a prompt]" : ""}`,
    ...(e.say ? [`say: ${e.say.ja}`] : []),
    ...(zh ? [`chinese: ${zh.simp}/${zh.trad} [${zh.mandarin.join(", ")}] [${zh.cantonese.join(", ")}] ${zh.relation}: ${zh.note}`] : []),
  ].join("\n");
}
const dialogueHead = (d: Dialogue) => `## ${d.id} ${d.title} — ${d.setting} (${d.register}) lesson ${d.lesson}`;
function dialogueItems(d: Dialogue): SheetItem[] {
  const plain = (segs: { t: string }[]) => segs.map((s) => s.t).join("");
  const item = (id: string, text: string): SheetItem => ({ id: `${d.id}.${id}`, text: `${d.id}.${id} ${text}` }), g = d.grammar;
  return [
    ...d.lines.map((l, i) => item(`line${i}`, `${d.speakers[l.speaker]!.name}: ${l.ja} | ${l.kana} | ${l.en}`)),
    ...d.questions.map((q, i) => item(`q${i}`, `${q.q} options: ${q.options.join(" / ")} ANSWER: ${q.options[q.answer]} (why: ${q.why})`)),
    ...d.gaps.map((x, i) => item(`gap${i}`, `${plain(x.before)}＿${plain(x.after)} options: ${x.options.join(" / ")} ANSWER: ${x.options[x.answer]} (why: ${x.why}) en: ${x.full.en}`)),
    ...(g ? [item("grammar", `${g.title}: ${g.body.join(" ")} EX: ${g.examples.map((x) => `${x.ja} = ${x.en}`).join("; ")} TRAP: ${g.trap}`)] : []),
  ];
}
const pairItem = (p: Pair): SheetItem => ({ id: p.id, text: `${p.id}: ${p.a.kana} ${p.a.written} "${p.a.meaning}" vs ${p.b.kana} ${p.b.written} "${p.b.meaning}"` });

type Printable = Pick<Course, "entries" | "dialogues" | "tests" | "pairs">;
const allDialogues = (c: Printable) => [...c.dialogues, c.tests.a, c.tests.b];
/** Everything the reviewer judges, one item per id, as printed. */
export const sheetItems = (c: Printable): SheetItem[] => [
  ...c.entries.map((e) => ({ id: e.id, text: entryText(e) })), ...allDialogues(c).flatMap(dialogueItems), ...c.pairs.map(pairItem),
];
export function printSheet(c: Printable, keep: (id: string) => boolean = () => true): string {
  const words = c.entries.filter((e) => keep(e.id)).map((e) => `\n${entryText(e)}\n`);
  const talks = allDialogues(c).map((d) => ({ d, items: dialogueItems(d).filter((x) => keep(x.id)) })).filter((x) => x.items.length)
    .map(({ d, items }) => `\n${dialogueHead(d)}\n${items.map((x) => `${x.text}\n`).join("")}`);
  const pairs = c.pairs.filter((p) => keep(p.id)).map((p) => `${pairItem(p).text}\n`);
  return [["# Words\n", words], ["# Dialogues\n", talks], ["# Minimal pairs\n", pairs]].filter(([, rows]) => rows!.length).map(([title, rows]) => title + (rows as string[]).join("")).join("\n");
}
/** Reads a printed sheet back into items, so records can be tied to a sheet from an earlier commit. */
export function parseSheet(sheet: string): Map<string, string> {
  const items = new Map<string, string>();
  for (const block of sheet.split("\n\n")) {
    const word = /^## (w\d{3}) /.exec(block);
    if (word) { items.set(word[1]!, block.replace(/\n+$/, "")); continue; }
    for (const line of block.split("\n")) { const id = /^([a-z]\w\.(?:line|q|gap)\d+|[a-z]\w\.grammar)(?= )|^([a-z-]+-\d+)(?=: )/.exec(line); if (id) items.set(id[0], line); }
  }
  return items;
}

/* ── State of each item ── */
export type ReviewState = { state: "passed" | "missing" | "stale" | "fix" | "unresolved"; sha: string; record?: ReviewItem };
export const SETTLED = /^(applied|kept): \S.{9,}/;
export function reviewState(item: SheetItem, file: ReviewFile | undefined): ReviewState {
  const sha = textSha(item.text), record = file?.items[item.id];
  if (!record) return { state: "missing", sha };
  if (record.textSha !== sha) return { state: "stale", sha, record };
  if (record.verdict === "ok") return { state: "passed", sha, record };
  if (record.verdict === "minor") return { state: SETTLED.test(record.resolution ?? "") ? "passed" : "unresolved", sha, record };
  return { state: "fix", sha, record };
}
const waiting = (s: ReviewState) => s.state === "missing" || s.state === "stale";

/** The author of the course cannot be its second reviewer. */
export const isAuthor = (reviewer: string) => /opus[ -]5[.-]6/i.test(reviewer);

export function reviewProblems(course: Printable, file: ReviewFile): string[] {
  const items = sheetItems(course), ids = new Set(items.map((i) => i.id)), errors: string[] = [];
  if (!file.reviewer?.trim() || !/^\d{4}-\d\d-\d\d$/.test(file.date)) errors.push("review: the file needs a reviewer and a date");
  for (const r of new Set([file.reviewer, ...Object.values(file.items).flatMap((i) => i.reviewer ?? [])])) if (isAuthor(r)) errors.push(`review: ${r} wrote the course, so it cannot be the second reviewer`);
  for (const item of items) {
    const { state, record } = reviewState(item, file);
    if (state === "missing") errors.push(`review ${item.id}: not reviewed by a second model`);
    if (state === "stale") errors.push(`review ${item.id}: the text changed after the review`);
    if (state === "fix") errors.push(`review ${item.id}: the reviewer asks for a fix: ${record!.note}`);
    if (state === "unresolved") errors.push(`review ${item.id}: a minor note without a resolution ("applied: …" or "kept: …"): ${record!.note}`);
  }
  for (const id of Object.keys(file.items)) if (!ids.has(id)) errors.push(`review ${id}: no such item in the course`);
  return errors;
}

/** Rows shown for a word. They say what was done, and what was not. */
export function reviewChecks(e: Entry, file: ReviewFile | undefined): Record<string, EntryCheck> {
  const { state, record } = reviewState({ id: e.id, text: entryText(e) }, file), by = record && `${record.reviewer ?? file!.reviewer}, ${record.date ?? file!.date}`;
  const source = {
    missing: "Not reviewed yet", stale: `Changed after the review by ${by}. Waiting to be reviewed again`,
    fix: `${by}: asks for a fix`, unresolved: `${by}: minor note, not settled`, passed: record?.verdict === "minor" ? `${by}: minor note, ${record.resolution}` : `${by}: no problem found`,
  }[state];
  return { "Second-model review": { source, passed: state === "passed" }, "Native speaker": { source: "Not done. No native speaker has checked this.", passed: false } };
}

/* ── For the reviewer ── */
export function printPending(course: Printable, file: ReviewFile | undefined): string {
  const todo = new Map(sheetItems(course).map((i) => [i.id, reviewState(i, file)] as const).filter(([, s]) => waiting(s)));
  const head = `# Waiting for the second reviewer: ${todo.size}\n\nMade by \`npm run content\`. Do not edit.\n`;
  if (!todo.size) return `${head}\nEvery item has a verdict for its present text.\n`;
  return `${head}
These items are new or changed since they were last judged. Judge each one as it stands: is the Japanese correct and natural, do the kana and the English match, is exactly one answer right, is the Chinese note true? The whole course is in \`sheet.md\` for context.

Verdicts: \`ok\`, \`minor\` (better changed, note says how) or \`fix\` (wrong, must change). Answer with a JSON file and merge it with \`npm run review:merge -- <file.json>\`:

\`\`\`json
{"reviewer": "model name and id", "date": "YYYY-MM-DD", "items": {"<id>": {"verdict": "ok", "note": "", "textSha": "<copied from the table below>"}}}
\`\`\`

${printSheet(course, (id) => todo.has(id))}
# textSha

| id | textSha |
|---|---|
${[...todo].map(([id, s]) => `| ${id} | ${s.sha} |`).join("\n")}
`;
}

/** Adds a reviewer's verdicts. Refuses the whole file when any verdict is not about the present text. */
export function mergeReview(file: ReviewFile, incoming: ReviewFile, course: Printable): ReviewFile {
  const now = new Map(sheetItems(course).map((i) => [i.id, textSha(i.text)])), bad: string[] = [];
  if (!incoming.reviewer?.trim()) bad.push("no reviewer");
  else if (isAuthor(incoming.reviewer)) bad.push(`${incoming.reviewer} wrote the course, so it cannot be the second reviewer`);
  if (!/^\d{4}-\d\d-\d\d$/.test(incoming.date ?? "")) bad.push("date must be YYYY-MM-DD");
  const rows = Object.entries(incoming.items ?? {});
  if (!rows.length) bad.push("no items");
  const items = { ...file.items };
  for (const [id, r] of rows) {
    if (!now.has(id)) { bad.push(`${id}: no such item`); continue; }
    if (r.textSha !== now.get(id)) bad.push(`${id}: textSha is not that of the present text`);
    if (!["ok", "minor", "fix"].includes(r.verdict)) bad.push(`${id}: verdict must be ok, minor or fix`);
    if (r.verdict !== "ok" && !r.note?.trim()) bad.push(`${id}: ${r.verdict} needs a note`);
    items[id] = {
      verdict: r.verdict, note: r.note ?? "", textSha: r.textSha,
      ...(incoming.reviewer !== file.reviewer && { reviewer: incoming.reviewer }), ...(incoming.date !== file.date && { date: incoming.date }),
    };
  }
  if (bad.length) throw new Error(`Nothing was merged:\n${bad.map((b) => `  ${b}`).join("\n")}`);
  // Keep the order of the sheet, and drop records of items that no longer exist.
  return { ...file, items: Object.fromEntries([...now.keys()].flatMap((id) => (items[id] ? [[id, items[id]]] : []))) };
}
export const printReviews = (f: ReviewFile) => `${JSON.stringify(f, null, 1)}\n`;
