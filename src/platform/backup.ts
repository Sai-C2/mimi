import { SCHEMA_VERSION, type Backup, type Progress } from "../types.ts";
import { canonicalJson } from "./canonical.ts";
import { DATA_STORES } from "./db.ts";
import { migrate, type RawProgress, type SchemaOptions } from "./migrations.ts";

/** Covers every field except the checksum itself. */
export async function checksum(b: object): Promise<string> {
  const { sha256: _own, ...rest } = b as { sha256?: string };
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalJson(rest)));
  return Array.from(new Uint8Array(hash), (x) => x.toString(16).padStart(2, "0")).join("");
}

export async function makeBackup(progress: Progress, contentVersion: string, nowIso: string): Promise<Backup> {
  const { cards, reviews, trials, sessions, assessments, issues, settings, active } = progress;
  const body = { app: "jp" as const, schemaVersion: SCHEMA_VERSION, contentVersion, exportedAt: nowIso, cards, reviews, trials, sessions, assessments, issues, settings, active };
  // Through JSON first, so the checksum covers exactly what the file will hold.
  const plain = JSON.parse(JSON.stringify(body)) as Omit<Backup, "sha256">;
  return { ...plain, sha256: await checksum(plain) };
}

/* ───────── Checking a file ───────── */

type Check = (v: unknown) => boolean;
const str: Check = (v) => typeof v === "string";
const text: Check = (v) => typeof v === "string" && v.length > 0;
const num: Check = (v) => typeof v === "number" && Number.isFinite(v);
const count: Check = (v) => Number.isInteger(v) && (v as number) >= 0;
const bool: Check = (v) => typeof v === "boolean";
const iso: Check = (v) => typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) && !Number.isNaN(Date.parse(v));
const day: Check = (v) => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v));
const nul = (c: Check): Check => (v) => v === null || c(v);
const opt = (c: Check): Check => (v) => v === undefined || c(v);
const of = (...list: unknown[]): Check => (v) => list.includes(v);
const list = (c: Check): Check => (v) => Array.isArray(v) && v.every(c);
const map = (c: Check): Check => (v) => isObject(v) && Object.values(v).every(c);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** Unknown extra fields are allowed and kept. */
const shape = (fields: Record<string, Check>): Check => (v) => isObject(v) && Object.entries(fields).every(([k, c]) => c(v[k]));

const grade = of("again", "good"), side = of("a", "b"), voice = of("f1", "f2", "m1", "m2", "held"), contrast = of("voicing", "long", "sokuon", "nasal", "ra-na");
const block = of("reviews", "new", "dialogue", "practice", "finish"), practice = of("pairs", "dictation", "shadowing");
const choices = list(nul(count));

const ROWS: Record<(typeof DATA_STORES)[number], Check> = {
  cards: shape({
    id: text, entryId: text, type: of("ear", "eye", "say"), suspended: bool, unlockedAt: iso, unlockDay: day, introducedDay: nul(day), lastDay: nul(day), dueDay: nul(day),
    fsrs: nul(shape({ due: iso, stability: num, difficulty: num, scheduled_days: num, reps: count, lapses: count, state: of(0, 1, 2, 3), last_review: opt(iso) })),
  }),
  reviews: shape({ id: text, cardId: text, at: iso, grade, ms: num, replays: count, typed: opt(str), day, gap: nul(num), first: bool, sessionId: text }),
  trials: shape({ id: text, at: iso, contrast, pairId: text, voice, side, correct: bool, heldOut: bool, ms: num, task: str }),
  sessions: shape({
    id: text, date: day, startedAt: iso, endedAt: iso, n: count, dialogueId: text, dialogueDay: of("A", "B"), blocks: list(shape({ name: block, seconds: num })),
    completed: bool, dialogueCompleted: bool, questions: opt(shape({ correct: count, total: count })), newIntroduced: count, newLimit: count, newPausedReason: opt(str),
  }),
  assessments: shape({
    id: of("base-paper", "base-audio", "base-pairs", "base-dialogue", "final-pairs", "final-dialogue", "final-audio"), startedAt: iso, finishedAt: nul(iso), day,
    order: list(str), results: map(bool), choices: opt(map(num)), typed: opt(map(str)), note: opt(str),
  }),
  issues: shape({ id: text, at: iso, ref: str, label: str, note: str, cardId: opt(text), resolved: bool }),
};
const SETTINGS = shape({ installedAt: nul(iso), onboarded: bool, audioChecked: bool, persisted: nul(bool), lastBackupAt: nul(iso), backupSnoozedAt: nul(iso), micAsked: bool, contentVersion: str, effects: opt(bool), keys: opt(bool) });
const ACTIVE = nul(shape({
  id: text, day, n: count, startedAt: iso, dialogueId: text, dialogueDay: of("A", "B"), block, ms: shape({ reviews: num, new: num, dialogue: num, practice: num, finish: num }),
  reviews: list(text), reviewPos: count, fill: of("none", "ear2", "replay", "done"), ear2: practice, replayId: nul(text), fresh: list(text), freshPos: count, newLimit: count, newPausedReason: opt(str),
  dialogueStep: count, dialogueDone: bool, answers: choices, gapAnswers: choices, shadowLine: count, practice, practiceDone: bool, practicePos: count, misses: list(text), reaskPos: count,
  ended: of(null, "complete", "incomplete"),
}));

/** The first part that does not hold together, or null. */
export function findProblem(p: RawProgress): string | null {
  for (const s of DATA_STORES) {
    const rows = p[s];
    if (!Array.isArray(rows)) return s;
    const bad = rows.findIndex((r) => !ROWS[s](r));
    if (bad >= 0) return `${s} ${bad + 1}`;
    if (new Set(rows.map((r: { id: string }) => r.id)).size !== rows.length) return `${s}, repeated id`;
  }
  if (!SETTINGS(p.settings)) return "settings";
  return ACTIVE(p.active) ? null : "active session";
}

const NOT_OURS = "This file is not a Mimi backup. Nothing was changed.";
const DAMAGED = "This backup is damaged or incomplete, so it was not used. Nothing was changed. Try an earlier backup.";
const NEWER = "This backup was made by a newer version of Mimi. Update Mimi first, then restore it. Nothing was changed.";
const TOO_OLD = "This backup comes from an older version that Mimi can no longer read. Nothing was changed.";

/** Checks the whole file before anything is touched. The second argument exists for tests of future schema changes. */
export async function readBackup(file: string, options: SchemaOptions = {}): Promise<{ ok: true; backup: Backup } | { ok: false; message: string }> {
  const version = options.version ?? SCHEMA_VERSION;
  const no = (message: string) => ({ ok: false as const, message });
  let raw: unknown;
  try { raw = JSON.parse(file.replace(/^\uFEFF/, "")); }
  catch { return no(/^\s*\{\s*"app"\s*:\s*"jp"/.test(file) ? DAMAGED : NOT_OURS); }
  if (!isObject(raw) || raw.app !== "jp") return no(NOT_OURS);
  if (!Number.isInteger(raw.schemaVersion)) return no(DAMAGED);
  const from = raw.schemaVersion as number;
  if (from > version) return no(NEWER);
  if (raw.sha256 !== (await checksum(raw))) return no(DAMAGED);
  let backup = raw as unknown as Backup;
  if (from < version) {
    const { app, contentVersion, exportedAt, schemaVersion: _v, sha256: _h, ...data } = raw;
    try {
      const body = { ...migrate(data, from, options), app, contentVersion, exportedAt, schemaVersion: version };
      backup = { ...body, sha256: await checksum(body) } as unknown as Backup;
    } catch (e) { console.error("Backup migration failed", e); return no(TOO_OLD); }
  }
  const problem = !iso(backup.exportedAt) || !str(backup.contentVersion) ? "header" : findProblem(backup as unknown as RawProgress);
  if (problem) { console.error(`Backup rejected: ${problem}`); return no(DAMAGED); }
  return { ok: true, backup };
}

/** Only the learner's data, ready for `store.replaceAll`. */
export function progressOf(b: Backup): Progress {
  const { cards, reviews, trials, sessions, assessments, issues, settings, active } = b;
  return { cards, reviews, trials, sessions, assessments, issues, settings, active };
}

/* ───────── Getting it off the phone ───────── */

export const backupName = (b: Backup) => `mimi-backup-${b.exportedAt.slice(0, 16).replace("T", "-").replace(":", "")}.json`;

/** Call from a tap. Uses the share sheet. The download is only for browsers that cannot share files. */
export async function shareBackup(b: Backup): Promise<{ ok: boolean; message: string; /** Only started, and nobody can say whether it finished. */ unsure?: boolean }> {
  const file = new File([JSON.stringify(b)], backupName(b), { type: "application/json" });
  // Files only: with a title or text, iOS saves a second text file next to the backup.
  const data = { files: [file] };
  if (navigator.canShare?.(data)) {
    try { await navigator.share(data); return { ok: true, message: "The backup file was handed over. Mimi cannot see where it went, so check that it is in the Files app." }; }
    catch (e) {
      if (e instanceof Error && e.name === "AbortError") return { ok: false, message: "The backup was not saved because the share sheet was closed." };
      console.error("Sharing the backup failed", e);
      // No download here: a Home Screen app may show the file instead of saving it, and that must not count as a backup.
      return { ok: false, message: "The share sheet did not open, so the backup was not saved. Try again." };
    }
  }
  try {
    const url = URL.createObjectURL(file), a = document.createElement("a");
    a.href = url; a.download = file.name; a.hidden = true;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return { ok: true, unsure: true, message: `The download of ${file.name} has started. Mimi cannot see if it finished, so check that the file is in your downloads.` };
  } catch { return { ok: false, message: "The backup could not be saved. Your progress is still on this iPhone." }; }
}
