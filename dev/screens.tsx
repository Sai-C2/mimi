/** Fixture gallery for the non-session screens. Development only: it is not an input of the production build.
 *  /dev/screens.html lists the states, ?s=<name> shows one, &font=135 scales text. All progress here is invented for layout. */
import { Buddy, Talk } from "../src/ui/Buddy.tsx";
import { render } from "preact";
import { useState } from "preact/hooks";
import type { App, OfflineState, Route, TodayState } from "../src/app/contract.ts";
import { DIALOGUES, TEST_DIALOGUES, type DialogueSource } from "../content/source/dialogues.ts";
import { PAIR_ROWS } from "../content/source/pairs.ts";
import { WORD_ROWS } from "../content/source/words.ts";
import { AssessmentScreen } from "../src/screens/assessment/AssessmentScreen.tsx";
import { InstallScreen } from "../src/screens/install/InstallScreen.tsx";
import { WelcomeScreen } from "../src/screens/install/WelcomeScreen.tsx";
import { ProgressScreen } from "../src/screens/progress/ProgressScreen.tsx";
import { RestoreSheet } from "../src/screens/settings/RestoreSheet.tsx";
import { SettingsScreen } from "../src/screens/settings/SettingsScreen.tsx";
import { TodayScreen } from "../src/screens/today/TodayScreen.tsx";
import { TabBar } from "../src/ui/TabBar.tsx";
import { type ActiveSession, type Assessment, type AssessmentId, type Backup, type Card, type Contrast, type Course, type Dialogue, type Entry, type Progress, type Review, type Seg, type Sentence, type Session, type Settings, type Trial, TRAIN_VOICES } from "../src/types.ts";
import "../src/styles/app.css";
import "../src/styles/session.css";

/* ── Course: the built file when it exists, else a rough one parsed from the authored source ── */
const segs = (s: string): Seg[] => [...s.matchAll(/\{([^|}]+)\|([^}]+)\}|( )|([^{ ]+)/g)].map((m) => (m[1] ? { t: m[1], r: m[2] } : { t: m[3] ?? m[4] }));
const sent = (ja: string, en: string, audio: string): Sentence => { const g = segs(ja); return { segs: g, tokens: g.map((x) => ({ segs: [x] })), ja: g.map((x) => x.t.trim()).join(""), kana: g.map((x) => x.r ?? x.t).join(""), en, origin: "ai", sourceRef: "fixture", audio }; };
const dialogue = (d: DialogueSource): Dialogue => ({ ...d, lines: d.lines.map((l, i) => ({ ...sent(l.ja, l.en, `line/${d.id}/${i}`), speaker: l.s })), gaps: [], grammar: undefined });
const fixtureCourse = (): Course => ({
  contentVersion: "fixture",
  entries: WORD_ROWS.trim().split("\n").map((r): Entry => {
    const [id, lesson, w, , meaning, say, ex, en, context] = splitRow(r);
    const g = segs(w), odd = Number(id.slice(1)) % 2;
    return { id, written: g.map((x) => x.t).join(""), readings: [g.map((x) => x.r ?? x.t).join("")], segs: g, pos: "", origin: "wago", meaning, context, example: sent(ex, en, `example/${id}`), audio: { word: odd ? [`word/${id}/f1`, `word/${id}/m2`] : [`word/${id}/f2`, `word/${id}/m1`], example: `example/${id}` }, active: say === "S", lesson: Number(lesson), hasKanji: g.some((x) => x.r), jmdict: { seq: 0, sense: 0 }, checks: {} };
  }),
  dialogues: DIALOGUES.map(dialogue), tests: { a: dialogue(TEST_DIALOGUES[0]), b: dialogue(TEST_DIALOGUES[1]) },
  pairs: (() => { const n: Record<string, number> = {}; return PAIR_ROWS.trim().split("\n").map((r) => { const [c, ak, aw, am, aa, bk, bw, bm, ba] = r.split("|"); n[c] = (n[c] ?? 0) + 1; return { id: `${c}-${n[c]}`, contrast: c as Contrast, a: { kana: ak, written: aw, meaning: am, accent: +aa }, b: { kana: bk, written: bw, meaning: bm, accent: +ba }, samePitch: aa === ba }; }); })(),
  credits: [
    { name: "Irodori-TTS v5 Small", use: "All made voices. Audio generated for this app.", licence: "Fixture licence text", url: "https://huggingface.co/Aratako" },
    { name: "JMdict and KANJIDIC2", use: "Word readings, meanings and kanji readings, from the Electronic Dictionary Research and Development Group.", licence: "CC BY-SA 4.0", url: "https://www.edrdg.org/" },
    { name: "CC-CEDICT", use: "Chinese comparisons.", licence: "CC BY-SA 4.0", url: "https://cc-cedict.org/" },
  ],
});
/** Rows contain | inside {kanji|kana} too, so split outside braces. */
const splitRow = (r: string) => { const out: string[] = []; let cur = "", depth = 0; for (const c of r) { if (c === "{") depth++; if (c === "}") depth--; if (c === "|" && !depth) { out.push(cur); cur = ""; } else cur += c; } return [...out, cur]; };

/* ── Progress ── */
const DAY = "2026-12-26", at = (day: string, h = 20) => new Date(`${day}T${String(h).padStart(2, "0")}:10:00`).toISOString();
const add = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const settings: Settings = { installedAt: at("2026-12-10"), onboarded: true, audioChecked: true, persisted: true, lastBackupAt: at("2026-12-22"), backupSnoozedAt: null, micAsked: false, contentVersion: "fixture" };
const empty = (): Progress => ({ cards: [], reviews: [], trials: [], sessions: [], assessments: [], issues: [], settings: { ...settings, lastBackupAt: null }, active: null });
const CONTRASTS: Contrast[] = ["voicing", "long", "sokuon", "nasal", "ra-na"];
let course: Course;

function test(id: AssessmentId, upto: number, share: number): Assessment {
  const order = id === "base-audio" ? course.entries.map((e) => e.id) : id === "final-audio" ? course.entries.slice(0, 21).map((e) => e.id)
    : id.endsWith("pairs") ? Array.from({ length: 160 }, (_, j) => { const i = (j * 67) % 160; return `${course.pairs[i % 40].id}/${(i / 40) % 2 < 1 ? "a" : "b"}/${i < 80 ? 1 : 2}`; })
    : id.endsWith("dialogue") ? Array.from({ length: 10 }, (_, i) => String(i)) : [];
  const n = Math.min(upto, order.length), results = Object.fromEntries(order.slice(0, n).map((k, i) => [k, (i * 37) % 100 < share * 100]));
  return { id, startedAt: at(id.startsWith("base") ? add(DAY, -15) : DAY), finishedAt: upto >= order.length ? at(id.startsWith("base") ? add(DAY, -15) : DAY) : null, day: id.startsWith("base") ? add(DAY, -15) : DAY, order, results, choices: id.endsWith("dialogue") ? { listens: upto ? 2 : 0 } : {} };
}
/** `n` sessions on consecutive days ending the day before `end`. */
function pilot(n: number, end = DAY): Progress {
  const p: Progress = { ...empty(), settings: { ...settings } };
  p.assessments = [{ ...test("base-paper", 0, 0), finishedAt: at(add(DAY, -15)), note: "Vocabulary 12 of 21, listening 9 of 24" }, test("base-audio", 100, 0.22), test("base-pairs", 160, 0.68), test("base-dialogue", 10, 0.4)];
  for (let i = 1; i <= n; i++) {
    const date = add(end, i - n - 1), id = `s${i}`;
    p.sessions.push({ id, date, startedAt: at(date), endedAt: at(date, 21), n: i, dialogueId: course.dialogues[Math.min(6, (i - 1) >> 1)].id, dialogueDay: i % 2 ? "A" : "B", blocks: [{ name: "reviews", seconds: 500 }, { name: "new", seconds: 170 }, { name: "dialogue", seconds: 610 }, { name: "practice", seconds: 350 }, { name: "finish", seconds: 60 + i * 5 }], completed: i !== 4, dialogueCompleted: i !== 4, questions: i % 2 ? { correct: 2, total: 3 } : undefined, newIntroduced: 3, newLimit: 3 });
    for (let k = 0; k < 3; k++) {
      const e = course.entries[(i - 1) * 3 + k]; if (!e) continue;
      const mk = (type: Card["type"], from: number, days: number[]) => {
        const c: Card = { id: `${e.id}:${type}`, entryId: e.id, type, fsrs: null, suspended: false, unlockedAt: at(date), unlockDay: date, introducedDay: null, lastDay: null, dueDay: null };
        let prev: string | null = null;
        for (const d of days) { const day = add(date, d + from); if (day >= end) break; const s = p.sessions.find((x) => x.date === day); const good = (Number(e.id.slice(1)) * 13 + d * 7 + from) % 10 > 2; p.reviews.push({ id: `${c.id}:${day}`, cardId: c.id, at: at(day), grade: good ? "good" : "again", ms: 6000 + ((k * 977 + d * 311) % 4000), replays: k, day, gap: prev ? (Date.parse(day) - Date.parse(prev)) / 864e5 : null, first: !prev, sessionId: s?.id ?? `s${Math.min(n, i + d + from)}` } as Review); prev = day; c.introducedDay ??= day; c.lastDay = day; c.dueDay = add(day, 3); }
        if (prev) p.cards.push(c);
      };
      mk("ear", 0, [0, 1, 4, 18]); if (e.hasKanji) mk("eye", 2, [0, 1, 4, 18]); if (e.active) mk("say", 5, [0, 3]);
    }
    if (i % 3 === 0) for (let t = 0; t < 40; t++) { const pair = course.pairs[(t * 11 + i) % 40]; p.trials.push({ id: `t${i}.${t}`, at: at(date), contrast: pair.contrast, pairId: pair.id, voice: TRAIN_VOICES[t % 4], side: t % 2 ? "a" : "b", correct: (t * 7 + i * 3 + CONTRASTS.indexOf(pair.contrast) * 2) % 10 < 7, heldOut: false, ms: 1500, task: "practice" } satisfies Trial); }
  }
  p.sessions.forEach((s) => { const m = new Set(p.reviews.filter((r) => r.day === s.date).map((r) => r.id)); p.reviews.forEach((r) => { if (m.has(r.id)) r.sessionId = s.id; }); s.newLimit = Math.max(3, p.reviews.filter((r) => r.first && r.day === s.date).length); });
  return p;
}
const ready = (o: Partial<OfflineState> = {}): OfflineState => ({ status: "ready", done: 742, total: 742, bytesDone: 11_400_000, bytesTotal: 11_400_000, updateReady: false, version: "1.0.0", ...o });
const MIN = [["reviews", "Reviews and ear practice", 9], ["new", "New prompts", 3], ["dialogue", "Dialogue", 10], ["practice", "Dictation", 6], ["finish", "Finish", 2]].map(([block, label, minutes]) => ({ block: String(block), label: String(label), minutes: Number(minutes) }));
const rdy = (o: Partial<Extract<TodayState, { k: "ready" }>> = {}): TodayState => ({ k: "ready", n: 4, dialogueDay: "B", dialogueNumber: 2, dueCount: 6, newCount: 3, missedDays: 0, lastWasPartial: false, pilotDay: 4, minutes: MIN, ...o });
const active = (): ActiveSession => ({ id: "s6", day: DAY, n: 6, startedAt: at(DAY), dialogueId: "d3", dialogueDay: "B", block: "dialogue", ms: { reviews: 540e3, new: 175e3, dialogue: 260e3, practice: 0, finish: 0 }, reviews: [], reviewPos: 0, fill: "done", ear2: "pairs", replayId: null, fresh: [], freshPos: 0, newLimit: 3, dialogueStep: 1, dialogueDone: false, answers: [], gapAnswers: [], shadowLine: 0, practice: "dictation", practiceDone: false, practicePos: 0, misses: [], reaskPos: 0, ended: null });
const done = (p: Progress, completed = true): TodayState => ({ k: "done", session: { ...(p.sessions.at(-1) as Session), completed, dialogueCompleted: completed }, tomorrow: { due: 8, fresh: 3, minutes: 1.6 } });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Spec = { app?: Partial<App>; view: (app: App) => preact.ComponentChild; tabs?: Route };
const today = (app: Partial<App>): Spec => ({ app, view: (a) => <TodayScreen app={a} />, tabs: "today" });
const assess = (id: AssessmentId, a: Assessment | null, p = empty()): Spec => ({ app: { assessmentId: id, progress: { ...p, assessments: [...p.assessments.filter((x) => x.id !== id), ...(a ? [a] : [])] } }, view: (x) => <AssessmentScreen app={x} /> });
const downloading: OfflineState = ready({ status: "downloading", done: 318, bytesDone: 4_800_000 });
const issues = [{ id: "i1", at: at("2026-12-20"), ref: "card:w025:ear", label: "デパート", note: "The example sentence sounds cut off at the end.", cardId: "w025:ear", resolved: false }, { id: "i2", at: at("2026-12-18"), ref: "dialogue:d2:3", label: "Dialogue 2, line 4", note: "", resolved: false }];

const SPECS = (): Record<string, () => Spec> => ({
  "install-ios": () => ({ view: () => <InstallScreen ios /> }),
  "install-other": () => ({ view: () => <InstallScreen ios={false} /> }),
  "welcome-download": () => ({ app: { offline: downloading }, view: (a) => <WelcomeScreen app={a} /> }),
  "welcome-evicted": () => ({ app: { offline: { ...downloading, error: "Some offline files are missing or damaged. They are being downloaded again. Your progress is separate." } }, view: (a) => <WelcomeScreen app={a} /> }),
  "today-update": () => today({ today: rdy(), progress: pilot(3), offline: ready({ updateReady: true }) }),
  "today-notice": () => today({ today: rdy(), progress: pilot(3), offline: ready({ error: "A newer version could not be downloaded yet. This version still works offline, and Mimi will try again." }) }),
  "settings-notice": () => ({ app: { progress: pilot(5), offline: ready({ error: "A newer version could not be downloaded yet. This version still works offline, and Mimi will try again." }) }, view: (a) => <SettingsScreen app={a} />, tabs: "settings" }),
  "welcome-ready": () => ({ view: (a) => <WelcomeScreen app={a} /> }),
  "welcome-error": () => ({ app: { offline: { ...downloading, status: "error", error: "The connection was lost." } }, view: (a) => <WelcomeScreen app={a} /> }),
  "welcome-sound": () => ({ view: (a) => <WelcomeScreen app={a} start="sound" /> }),
  "welcome-keep": () => ({ view: (a) => <WelcomeScreen app={a} start="keep" /> }),
  "today-baseline": () => today({ today: { k: "baseline", next: "base-paper", done: [], resume: false }, progress: empty() }),
  "today-baseline-resume": () => today({ today: { k: "baseline", next: "base-pairs", done: ["base-paper", "base-audio"], resume: true }, progress: { ...empty(), assessments: [test("base-audio", 100, 0.2), test("base-pairs", 63, 0.6)] } }),
  "today-ready-first": () => today({ today: rdy({ n: 1, dialogueNumber: 1, dialogueDay: "A", dueCount: 0 }), progress: { ...empty(), assessments: pilot(0).assessments.slice(1) } }),
  "today-ready": () => today({ today: rdy(), progress: pilot(3) }),
  "today-ready-14": () => today({ today: rdy({ n: 14, dialogueNumber: 7, dueCount: 17, newCount: 6 }), progress: pilot(13) }),
  "today-paused": () => today({ today: rdy({ n: 9, dueCount: 71, newCount: 0, minutes: MIN.map((m) => (m.block === "new" ? { ...m, minutes: 0 } : m)), missedDays: 7, dialogueNumber: 5, dialogueDay: "A", newPausedReason: "New prompts are paused until the waiting reviews fit in nine minutes." }), progress: { ...pilot(8), settings: { ...settings, lastBackupAt: at("2026-12-14") } } }),
  "today-partial": () => today({ today: rdy({ n: 5, lastWasPartial: true, dialogueNumber: 2 }), progress: { ...pilot(4), settings: { ...settings, lastBackupAt: null } } }),
  "today-resume": () => today({ today: { k: "resume", active: active(), minutesLeft: 14 }, progress: { ...pilot(5), active: active() } }),
  "today-done": () => { const p = pilot(4, add(DAY, 1)); return today({ today: done({ ...p, sessions: p.sessions.slice(0, 3) }), progress: p }); },
  "today-done-partial": () => { const p = pilot(4, add(DAY, 1)); return today({ today: done(p, false), progress: { ...p, settings: { ...settings, lastBackupAt: null } } }); },
  "today-final": () => today({ today: { k: "final", next: "final-pairs", done: [], resume: false }, progress: pilot(12, add(DAY, -2)) }),
  "today-after": () => { const p = pilot(14); p.assessments.push(test("final-pairs", 160, 0.8), test("final-dialogue", 10, 0.7), test("final-audio", 21, 0.8)); return today({ today: rdy({ n: 15, dialogueNumber: 1, dialogueDay: "A", dueCount: 14, newCount: 5, pilotDay: 16 }), progress: p }); },
  "cast": () => ({ view: () => <main style={{ padding: "16px", display: "grid", gap: "12px" }}>{["Mimi", "Li", "Tanaka", "Sato", "Mai", "Woman"].map((who) => <div key={who} style={{ display: "flex", gap: "8px" }}>{(["calm", "ask", "right", "wrong"] as const).map((m) => <Buddy key={m} who={who} mood={m} />)}</div>)}<Talk who="Mimi" right title="Right!">You heard every sound.</Talk></main> }),
  "paper": () => assess("base-paper", { ...test("base-paper", 0, 0), finishedAt: null }),
  "words-intro": () => assess("base-audio", test("base-audio", 0, 0)),
  "words-resume": () => assess("base-audio", test("base-audio", 36, 0.2)),
  "pairs-intro": () => assess("base-pairs", test("base-pairs", 0, 0)),
  "pairs-resume": () => assess("base-pairs", test("base-pairs", 62, 0.6)),
  "pairs-break": () => assess("base-pairs", test("base-pairs", 40, 0.6)),
  /** One answer before the break at 80. */ "pairs-brk": () => assess("base-pairs", test("base-pairs", 79, 0.6)),
  "dialogue-intro": () => assess("base-dialogue", test("base-dialogue", 0, 0)),
  "dialogue-questions": () => assess("base-dialogue", test("base-dialogue", 6, 0.6)),
  "finished-base": () => assess("base-pairs", test("base-pairs", 160, 0.6), { ...empty(), assessments: [test("base-audio", 100, 0.2)] }),
  "finished-base-last": () => assess("base-dialogue", test("base-dialogue", 10, 0.6), { ...empty(), assessments: [test("base-audio", 100, 0.2), test("base-pairs", 160, 0.6)] }),
  "finished-final": () => assess("final-pairs", test("final-pairs", 160, 0.81), pilot(12)),
  "finished-words": () => { const p = pilot(12); p.assessments.push(test("final-pairs", 160, 0.8), test("final-dialogue", 10, 0.7)); return assess("final-audio", test("final-audio", 21, 0.8), p); },
  "progress-empty": () => ({ app: { progress: empty() }, view: (a) => <ProgressScreen app={a} />, tabs: "progress" }),
  "progress-early": () => ({ app: { progress: pilot(3) }, view: (a) => <ProgressScreen app={a} />, tabs: "progress" }),
  "progress-final": () => { const p = pilot(14); p.issues = issues; p.assessments.push(test("final-pairs", 160, 0.8), test("final-dialogue", 10, 0.7), test("final-audio", 21, 0.8)); return { app: { progress: p }, view: (a) => <ProgressScreen app={a} />, tabs: "progress" }; },
  "settings": () => ({ app: { progress: { ...pilot(5), issues } }, view: (a) => <SettingsScreen app={a} />, tabs: "settings" }),
  "settings-fresh": () => ({ app: { progress: empty(), offline: downloading }, view: (a) => <SettingsScreen app={a} />, tabs: "settings" }),
  "settings-error": () => ({ app: { progress: { ...pilot(5), settings: { ...settings, persisted: false } }, offline: { ...downloading, status: "error", updateReady: true, error: "The connection was lost during the download." } }, view: (a) => <SettingsScreen app={a} />, tabs: "settings" }),
  "restore": () => ({ app: { progress: pilot(5) }, view: (a) => <><SettingsScreen app={a} /><RestoreSheet app={a} preview={preview} onClose={() => {}} /></>, tabs: "settings" }),
  "restore-sure": () => ({ app: { progress: pilot(5) }, view: (a) => <><SettingsScreen app={a} /><RestoreSheet app={a} preview={preview} sure onClose={() => {}} /></>, tabs: "settings" }),
});
const preview = { ok: true as const, backup: { sessions: [], reviews: [], trials: [], assessments: [] } as unknown as Backup, summary: { exportedAt: at("2026-12-21"), cards: 21, reviews: 48, sessions: 4, trials: 40, answers: 112 } };

function Host({ spec }: { spec: Spec }) {
  const [over, set] = useState<Partial<App>>({});
  const log = (name: string) => (...a: unknown[]) => { console.info("action", name, JSON.stringify(a)?.slice(0, 200)); return Promise.resolve(undefined as never); };
  const app: App = {
    course, progress: spec.app?.progress ?? empty(), route: spec.tabs ?? "today", offline: ready(), today: rdy(), step: null, assessmentId: null, day: DAY, ...spec.app, ...over,
    actions: {
      go: (r) => { console.info("go", r); set((o) => ({ ...o, route: r })); }, startSession: log("startSession"), grade: async () => true, next: log("next"), event: log("event"), trial: log("trial"), startAssessment: log("startAssessment"),
      saveAssessment: async (a) => { if (q.has("nosave")) return false; set((o) => { const p = o.progress ?? spec.app?.progress ?? empty(); return { ...o, progress: { ...p, assessments: [...p.assessments.filter((x) => x.id !== a.id), a] } }; }); return true; },
      report: async () => true, resolveIssue: log("resolveIssue"), saveSettings: log("saveSettings"),
      exportBackup: async () => { await wait(50); return { ok: true, message: "Backup saved." }; }, previewBackup: async (f) => { const t = await f.text(); return t.includes("ok") ? preview : { ok: false, message: "This file isn't a Mimi backup. Nothing was changed." }; },
      restoreBackup: async () => { await wait(300); return { ok: true, message: "Backup restored." }; }, retryOffline: log("retryOffline"),
    },
  };
  return <><div>{spec.view(app)}</div>{spec.tabs && <TabBar route={app.route} go={app.actions.go} />}</>;
}

const q = new URLSearchParams(location.search);
if (q.get("font")) document.documentElement.style.fontSize = `${(17 * Number(q.get("font"))) / 100}px`;
const built = await fetch("/course.json").then((r) => (r.ok && r.headers.get("content-type")?.includes("json") ? r.json() : null)).catch(() => null) as Course | null;
course = built ?? fixtureCourse();
const specs = SPECS(), name = q.get("s"), root = document.getElementById("app")!;
if (name && specs[name]) render(<Host spec={specs[name]()} />, root);
else render(<main style={{ padding: "24px" }}><h1 class="h1">Screens</h1><ul>{Object.keys(specs).map((k) => <li key={k}><a class="link" href={`?s=${k}`}>{k}</a></li>)}</ul></main>, root);
