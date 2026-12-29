/** Fixture gallery for the study session. Development only: no build entry points here. Open /dev/session.html, or ?s=<name> for one state. */
import "../src/styles/app.css";
import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { DIALOGUES, type DialogueSource } from "../content/source/dialogues.ts";
import { PAIR_ROWS } from "../content/source/pairs.ts";
import { WORD_ROWS } from "../content/source/words.ts";
import type { App } from "../src/app/contract.ts";
import { createAppStore, type AppStore, type View } from "../src/app/store.ts";
import { makeBackup, readBackup, shareBackup } from "../src/platform/backup.ts";
import { openStore } from "../src/platform/db.ts";
import type { AudioSnapshot, RecorderState } from "../src/platform/audio.contract.ts";
import { audio } from "../src/platform/audio.ts";
import { recorder } from "../src/platform/recorder.ts";
import { SessionScreen } from "../src/screens/session/SessionScreen.tsx";
import type { ActiveSession, Card, CardType, Contrast, Course, Dialogue, Entry, Review, Seg, Sentence, Step, Token } from "../src/types.ts";

const q = new URLSearchParams(location.search);

/* ───────── Course: the built one when present, else the authored source in the Course shape ───────── */
const segsOf = (s: string): Seg[] => s.split(/(\{[^}]+\}| )/).filter(Boolean).map((p) => { const m = p.match(/^\{(.+)\|(.+)\}$/); return m ? { t: m[1], r: m[2] } : { t: p }; });
const kanaOf = (g: Seg[]) => g.map((s) => s.r ?? s.t).join("");
const plain = (g: Seg[]) => g.filter((s) => s.t !== " ").map((s) => s.t).join("");
const ZH: Record<string, Entry["chinese"]> = {
  予約: { simp: "预约", trad: "預約", mandarin: ["yùyuē"], cantonese: ["jyu6 joek3"], relation: "partial", note: "Same idea. Japanese also uses it for hotels and restaurants, where Chinese often says 预订." },
  友達: { simp: "朋友", trad: "朋友", mandarin: ["péngyou"], cantonese: ["pang4 jau5"], relation: "same", note: "" },
};
function fixtureCourse(): Course {
  const rows = WORD_ROWS.trim().split("\n").map((r) => r.split("|").length > 8 ? r : r);
  const cut = (r: string) => { const out: string[] = []; let cur = "", deep = 0; for (const c of r) { if (c === "{") deep++; if (c === "}") deep--; if (c === "|" && !deep) { out.push(cur); cur = ""; } else cur += c; } return [...out, cur]; };
  const byWord = new Map<string, string>();
  const sentence = (ja: string, en: string, id: string): Sentence => {
    const segs = segsOf(ja), tokens: Token[] = segs.map((s) => ({ segs: [s], word: byWord.get(s.t) }));
    return { segs, tokens, ja: plain(segs), kana: kanaOf(segs), en, origin: "ai", sourceRef: "fixture", audio: id };
  };
  const parsed = rows.map(cut).filter((x) => x.length > 8);
  for (const x of parsed) byWord.set(segsOf(x[2])[0].t, x[0]);
  const entries = parsed.map((x): Entry => {
    const segs = segsOf(x[2]), written = plain(segs), n = +x[0].slice(1);
    return {
      id: x[0], written, segs, readings: [kanaOf(segs)], pos: /[うくすつぬむるぐぶ]$/.test(written) ? "verb" : "noun", origin: x[3] === "l" ? "loan" : x[3] === "k" ? "kango" : "wago", loanFrom: x[3] === "l" ? "English" : undefined,
      meaning: x[4], context: x[8], chinese: ZH[written], example: sentence(x[6], x[7], `example/${x[0]}`), active: x[5] !== "-",
      audio: { word: n % 2 ? [`word/${x[0]}/f1`, `word/${x[0]}/m2`] : [`word/${x[0]}/f2`, `word/${x[0]}/m1`], example: `example/${x[0]}` },
      lesson: +x[1], hasKanji: segs.some((s) => s.r), jmdict: { seq: 0, sense: 1 }, checks: {},
    };
  });
  const dialogue = (d: DialogueSource): Dialogue => ({
    ...d, lines: d.lines.map((l, i) => ({ ...sentence(l.ja, l.en, `line/${d.id}/${i}`), speaker: l.s, slow: `slow/${d.id}/${i}` })),
    gaps: d.gaps.map((g, i) => { const [b, a] = g.ja.split("＿"); return { before: segsOf(b), after: segsOf(a), options: g.options, optionReadings: g.options, answer: g.options.indexOf(g.gap), full: sentence(g.ja.replace("＿", g.gap), g.en, `gap/${d.id}/${i}`), why: g.why }; }),
    grammar: d.grammar && { ...d.grammar, examples: d.grammar.examples.map((e, i) => sentence(e.ja, e.en, `gram/${d.id}/${i}`)) },
  });
  const count: Record<string, number> = {};
  const pairs = PAIR_ROWS.trim().split("\n").map((r) => r.split("|")).filter((r) => r.length > 8).map((r) => ({ id: `${r[0]}-${(count[r[0]] = (count[r[0]] ?? 0) + 1)}`, contrast: r[0] as Contrast, a: { kana: r[1], written: r[2], meaning: r[3], accent: +r[4] }, b: { kana: r[5], written: r[6], meaning: r[7], accent: +r[8] }, samePitch: r[4] === r[8] }));
  return { contentVersion: "fixture", entries, dialogues: DIALOGUES.filter((d) => /^d/.test(d.id)).map(dialogue), tests: null as never, pairs, credits: [] };
}
const built = q.get("fixture") === null ? await fetch("../course.json").then((r) => (r.ok && r.headers.get("content-type")?.includes("json") ? r.json() : null), () => null) as Course | null : null;
const course = built ?? fixtureCourse();
document.documentElement.dataset.course = built ? "built" : "fixture";

/* ───────── Silent audio and microphone with controllable outcomes ───────── */
const w = window as unknown as { __events: unknown[]; __audio: { mode: "auto" | "hold" | "fail"; end(): void; ids: string[] }; __mic: { mode: RecorderState }; /** "full" makes grades and reports fail. */ __storage?: "full" };
w.__events = [];
w.__mic = { mode: (q.get("mic") as RecorderState) ?? "recording" };
if (q.get("realaudio") === null) {
  let snap: AudioSnapshot = { state: "idle", id: null }, tok = 0, finish: (() => void) | null = null;
  const subs = new Set<(s: AudioSnapshot) => void>(), put = (s: AudioSnapshot) => { snap = s; subs.forEach((f) => f(s)); };
  w.__audio = { mode: (q.get("audio") as "auto") ?? "auto", end: () => finish?.(), ids: [] };
  const one = async (id: string, t: number) => {
    w.__audio.ids.push(id);
    if (w.__audio.mode === "fail") { put({ state: "error", id, error: "This sound is not on your iPhone yet. Connect to the internet, then try again." }); return "error" as const; }
    put({ state: "playing", id });
    await new Promise<void>((f) => { finish = f; if (w.__audio.mode === "auto") setTimeout(f, 60); });
    return t === tok ? "ended" as const : "stopped" as const;
  };
  Object.assign(audio, {
    unlock: async () => {}, preload() {}, snapshot: () => snap, subscribe: (f: (s: AudioSnapshot) => void) => (subs.add(f), () => subs.delete(f)),
    stop() { tok++; const f = finish; finish = null; put({ state: "idle", id: null }); f?.(); },
    async play(id: string) { const t = ++tok; finish?.(); const r = await one(id, t); if (t === tok && r === "ended") put({ state: "idle", id: null }); return r; },
    async playAll(ids: string[], o?: { onItem?(i: number): void }) { const t = ++tok; finish?.(); for (let i = 0; i < ids.length; i++) { o?.onItem?.(i); const r = await one(ids[i], t); if (r !== "ended") return r; } put({ state: "idle", id: null }); return "ended" as const; },
    async playBlob(_b: Blob, id = "mine") { return (audio as { play(i: string): unknown }).play(id); },
  });
  let mic: RecorderState = "idle"; const ms = new Set<(s: RecorderState) => void>(), setMic = (s: RecorderState) => { mic = s; ms.forEach((f) => f(s)); };
  Object.assign(recorder, { start: async () => (setMic(w.__mic.mode), mic), stop: async () => (setMic("idle"), new Blob(["x"])), discard: () => setMic("idle"), state: () => mic, subscribe: (f: (s: RecorderState) => void) => (ms.add(f), () => ms.delete(f)) });
}

/* ───────── States ───────── */
const word = (written: string) => course.entries.find((e) => e.written === written) ?? course.entries[0];
const day = "2026-12-26", at = "2026-12-26T10:00:00.000Z";
const card = (e: Entry, type: CardType): Card => ({ id: `${e.id}:${type}`, entryId: e.id, type, fsrs: null, suspended: false, unlockedAt: at, unlockDay: day, introducedDay: null, lastDay: null, dueDay: null });
type State = { step: Step; active?: Partial<ActiveSession>; cards?: Card[]; reviews?: Partial<Review>[] };
const cardState = (written: string, type: CardType, phase: "review" | "new" | "reask" = "review", index = 2): State => { const c = card(word(written), type); return { step: { k: "card", phase, cardId: c.id, index, total: 8 }, cards: [c], active: { block: phase === "review" ? "reviews" : phase === "new" ? "new" : "finish" } }; };
const talk = (step: "listen1" | "listen2" | "questions" | "kana" | "listen3" | "kanji" | "gaps" | "shadow", dd: "A" | "B" = "A", id = "d5", active: Partial<ActiveSession> = {}): State => ({ step: { k: "dialogue", dialogueId: id, day: dd, step }, active: { block: "dialogue", dialogueId: id, dialogueDay: dd, ...active } });
const task = (kind: "pairs" | "dictation" | "shadowing", pos = 11, phase: "ear2" | "practice" = "practice"): State => ({ step: { k: "practice", phase, kind, dialogueId: "d5" }, active: { block: phase === "ear2" ? "reviews" : "practice", practicePos: pos, shadowLine: pos } });
const done: Partial<Review>[] = [...Array(5)].map((_, i) => ({ id: `r${i}`, cardId: "x:ear", grade: i === 2 ? "again" : "good", first: false })).concat([...Array(3)].map((_, i) => ({ id: `e${i}`, cardId: "x:eye", grade: i ? "good" : "again", first: false }))).concat([...Array(3)].map((_, i) => ({ id: `n${i}`, cardId: "y:ear", grade: "again", first: true }))) as Partial<Review>[];
const X = (id: string, type: CardType): Card => ({ ...card(course.entries[0], type), id });
export const STATES: Record<string, () => State> = {
  "ear": () => cardState("予約", "ear"), "ear-new": () => cardState("友達", "ear", "new", 0), "ear-loan": () => cardState("レストラン", "ear"), "ear-reask": () => cardState("予約", "ear", "reask", 0),
  "eye": () => cardState("予約", "eye"), "eye-long": () => cardState("土曜日", "eye"), "eye-reask": () => cardState("予約", "eye", "reask", 1),
  "say": () => cardState("予約", "say"), "say-reask": () => cardState("予約", "say", "reask", 1),
  "listen1": () => talk("listen1"), "listen2": () => talk("listen2"), "questions": () => talk("questions"), "questions-last": () => talk("questions", "A", "d5", { answers: [0, 1, null] }), "kana": () => talk("kana"), "listen3": () => talk("listen3"), "kanji": () => talk("kanji"), "kanji-d1": () => talk("kanji", "A", "d1"), "kana-d1": () => talk("kana", "A", "d1"), "kanji-d3": () => talk("kanji", "A", "d3"),
  "listenB": () => talk("listen1", "B"), "gaps": () => talk("gaps", "B"), "gaps-d3": () => talk("gaps", "B", "d3", { gapAnswers: [1, 0, null, null, null] }), "shadow": () => talk("shadow", "B", "d5", { shadowLine: 2 }), "shadow-long": () => talk("shadow", "B", "d1", { shadowLine: 5 }),
  "stay": () => ({ step: { k: "stay", dialogueId: "d5", day: "A", remainingMs: 130_000 }, active: { block: "dialogue" } }), "stay-open": () => ({ step: { k: "stay", dialogueId: "d5", day: "A", remainingMs: 0 }, active: { block: "dialogue" } }),
  "pairs": () => task("pairs"), "pairs-ear2": () => task("pairs", 0, "ear2"), "dictation": () => task("dictation", 2), "dictation-long": () => task("dictation", 7), "shadowing": () => task("shadowing", 1),
  "replay": () => ({ step: { k: "replay", dialogueId: "d1" }, active: { block: "reviews" } }),
  "summary": () => ({ step: { k: "summary" }, active: { block: "finish", dialogueDone: true, answers: [0, 1, 1] }, cards: [X("x:ear", "ear"), X("x:eye", "eye"), X("y:ear", "ear")], reviews: done }),
  "summary-short": () => ({ step: { k: "summary" }, active: { block: "finish", newLimit: 0, newPausedReason: "Reviews need more than nine minutes today." } }),
};

function Fixture({ s }: { s: State }) {
  const [st, set] = useState({ active: { id: "s5", day, n: 9, startedAt: at, dialogueId: "d5", dialogueDay: "A", block: "reviews", ms: { reviews: 74_000, new: 34_000, dialogue: 222_000, practice: 95_000, finish: 12_000 }, reviews: [], reviewPos: 0, fill: "none", ear2: "pairs", replayId: "d1", fresh: [], freshPos: 0, newLimit: 3, dialogueStep: 0, dialogueDone: false, answers: [null, null, null], gapAnswers: [null, null, null, null, null], shadowLine: 0, practice: "pairs", practiceDone: false, practicePos: 0, misses: [], reaskPos: 0, ended: null, ...s.active } as ActiveSession, step: s.step as Step | null });
  const log = (name: string, ...a: unknown[]) => { w.__events.push([name, ...a]); };
  const patch = (p: Partial<ActiveSession>) => set((x) => ({ ...x, active: { ...x.active, ...p } }));
  const app: App = {
    course, route: "session", offline: null as never, today: null as never, assessmentId: null, day, step: st.step,
    progress: { cards: s.cards ?? [], reviews: (s.reviews ?? []).map((r) => ({ sessionId: "s5", ...r })) as Review[], trials: [], sessions: [], assessments: [], issues: [], active: st.active, settings: { micAsked: q.get("asked") !== null } as never },
    actions: {
      go: (r: unknown) => log("go", r), grade: async (...a: unknown[]) => { log("grade", ...a); return w.__storage !== "full"; }, next: async (id: string) => log("next", id), trial: async (t: unknown, pos?: number) => { log("trial", t); if (pos !== undefined) patch({ practicePos: pos }); return true; }, report: async (...a: unknown[]) => { log("report", ...a); return w.__storage !== "full"; }, saveSettings: async (x: unknown) => log("settings", x),
      event: async (e: { e: string; index: number; choice: number; pos: number; ms: number }) => {
        log("event", e);
        if (e.e === "answer") patch({ answers: st.active.answers.map((x, i) => (i === e.index ? e.choice : x)) });
        if (e.e === "gap") patch({ gapAnswers: st.active.gapAnswers.map((x, i) => (i === e.index ? e.choice : x)) });
        if (e.e === "shadowLine") patch({ shadowLine: e.index });
        if (e.e === "practicePos") patch({ practicePos: e.pos });
        if (e.e === "tick") set((x) => ({ ...x, active: { ...x.active, ms: { ...x.active.ms, [x.active.block]: x.active.ms[x.active.block] + e.ms } } }));
        if (e.e === "dialogueStep" && st.step?.k === "dialogue") { const list = st.step.day === "A" ? ["listen1", "listen2", "questions", "kana", "listen3", "kanji"] : ["listen1", "gaps", "shadow"]; const n = list[list.indexOf(st.step.step) + 1]; set((x) => ({ ...x, step: n ? { ...st.step, step: n } as Step : { k: "stay", dialogueId: "d5", day: "A", remainingMs: 100_000 } })); }
      },
    } as unknown as App["actions"],
  };
  return <SessionScreen app={app} />;
}
/** ?live runs the real store and session rules on a separate throwaway database, with silent audio. */
function Live({ store }: { store: AppStore }) {
  const [v, set] = useState<View>(store.view());
  useEffect(() => { const off = store.subscribe(set); void store.start().then(() => store.actions.startSession()); return () => void off(); }, []);
  if (v.k !== "ready") return <p>{v.k}</p>;
  return v.app.route === "session" ? <SessionScreen app={v.app} /> : <div class="live-over"><button type="button" onClick={() => void store.actions.startSession()}>{v.app.today.k}</button></div>;
}
const name = q.get("s");
if (q.get("text")) { const px = (17 * +q.get("text")!) / 100; document.head.append(Object.assign(document.createElement("style"), { textContent: `html{font-size:${px}px !important}` })); }
if (q.get("live") !== null) {
  let skew = 0;
  const store = createAppStore({ openStore: async () => {
    const db = await openStore("mimi-dev-live"), p = await db.load(), t = new Date(Date.now() - 864e5).toISOString();
    if (!p.assessments.length) await db.commit({ put: { assessments: (["base-paper", "base-audio", "base-pairs", "base-dialogue"] as const).map((id) => ({ id, startedAt: t, finishedAt: t, day: t.slice(0, 10), order: [], results: {} })) } });
    return db;
  }, loadCourse: async () => course, now: () => new Date(Date.now() + skew), startOffline: () => ({ retry() {} }), requestPersist: async () => null, makeBackup, readBackup, shareBackup });
  Object.assign(w, { __store: store, __skip: (days: number) => { skew += days * 864e5; return store.shown(); } });
  render(<Live store={store} />, document.getElementById("app")!);
} else render(name && STATES[name] ? <Fixture s={STATES[name]()} /> : <ul style={{ padding: "20px" }}>{Object.keys(STATES).map((k) => <li key={k}><a href={`?s=${k}`}>{k}</a></li>)}</ul>, document.getElementById("app")!);
