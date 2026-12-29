import type { Assessment, AssessmentId, CardType, Contrast, Course, Day, Dialogue, Progress, Session } from "../types.ts";
import { checkDictation, checkHeard, slips, type Slip } from "./answer.ts";
import { addDays, diffDays } from "./days.ts";
import { contrastAccuracy } from "./pairs.ts";
import { KNOWN_GAP_DAYS } from "./scheduler.ts";

export const PILOT_DAYS = 14;
export type MeasureId = "sessions" | "length" | "words" | "dialogue" | "voice" | "content";
/** `right` out of `of`. A rate without data is null, never 0 of 0. */
export type Ratio = { right: number; of: number };
export type Measure = {
  id: MeasureId; label: string; target: string;
  /** Ready to print, null when there is no data. */ value: string | null;
  /** The count behind the value, in words: "160 trials", "3 sessions". */ basis: string | null;
  status: "met" | "not met" | "no data yet";
  /** The result can still change, so "not met" means not met so far. */ open: boolean;
  /** Spec section 10: what to do when the target is missed. */ ifMissed: string;
  /** The day 0 figure to compare with. */ baseline?: Ratio; result?: Ratio;
};
/** One card type. The two criteria are never merged, and neither are the card types. */
export type SkillEvidence = {
  /** Words introduced for this card type. The denominator of the other counts. */ met: number;
  /** Words with at least one right answer. */ correctOnce: number;
  /** Words passed after a gap of 14 days or more. */ known: number;
  /** Words shown again after a gap of 14 days or more, passed or not. */ tested14: number;
};
export type Evidence = {
  pilotStart: Day | null; /** 1 on the day of the first session, null before it. */ pilotDay: number | null; pilotOver: boolean;
  measures: Measure[];
  /** Words typed by ear on listening cards. It never touches the schedule. null before the first one. */ heard: { ratio: Ratio; slips: { slip: Slip; words: number }[] } | null;
  listening: SkillEvidence; reading: SkillEvidence; speaking: SkillEvidence;
  /** null when nothing was answered. Training uses the four practice voices, the tests only the held-out voice. */
  contrasts: { contrast: Contrast; training: Ratio | null; before: Ratio | null; after: Ratio | null }[];
  /** First answers to the lesson dialogue questions. */ dialogueQuestions: Ratio | null;
};

/** The first study session. The 14 day pilot and day 15 are counted from here. */
export function pilotStart(progress: Progress): Day | null {
  const days = [...progress.sessions.map((s) => s.date), ...(progress.active ? [progress.active.day] : [])];
  return days.length ? days.reduce((a, b) => (b < a ? b : a)) : null;
}
/** Each stored step of a test with its answer, so that two copies can be compared: a typed word and its chosen meaning are two steps. */
const testSteps = (all: Assessment[]): string[] => all.flatMap((a) => [
  ...Object.entries(a.results).map(([k, v]) => `${a.id} result ${k} ${v} ${a.choices?.[k] ?? ""}`), ...Object.entries(a.typed ?? {}).map(([k, v]) => `${a.id} typed ${k} ${v}`),
  ...(["listens", "skipped"] as const).flatMap((kind) => Array.from({ length: a.choices?.[kind] ?? 0 }, (_, i) => `${a.id} ${kind} ${i}`)), ...(a.finishedAt ? [`${a.id} finished`] : []),
]);
/** How many steps of the tests are in `here` and not in `there`. */
export const stepsMissing = (here: Assessment[], there: Assessment[]): number => { const has = new Set(testSteps(there)); return testSteps(here).filter((x) => !has.has(x)).length; };
/** Everything answered in the tests so far, finished or not. Lines typed in a dialogue test have no result of their own. */
export const testAnswers = (all: Assessment[]): number => all.reduce((n, a) => n + new Set([...Object.keys(a.results), ...Object.keys(a.typed ?? {})]).size, 0);
/** Words first heard in sessions 1 to 7, in the order they were met. */
export function wordsMet(progress: Progress, sessions = 7): string[] {
  const early = new Set(progress.sessions.filter((s) => s.n <= sessions).map((s) => s.id));
  const entry = new Map(progress.cards.filter((c) => c.type === "ear").map((c) => [c.id, c.entryId]));
  return [...new Set(progress.reviews.filter((r) => r.first && early.has(r.sessionId)).sort((a, b) => (a.at < b.at ? -1 : 1)).flatMap((r) => entry.get(r.cardId) ?? []))];
}
export const activeSeconds = (s: Session): number => s.blocks.reduce((sum, b) => sum + b.seconds, 0);

const finished = (progress: Progress, id: AssessmentId): Assessment | undefined => progress.assessments.find((a) => a.id === id && a.finishedAt !== null);
/** Unanswered items of a finished test count as wrong. */
const score = (a: Assessment | undefined, keep: (item: string) => boolean = () => true): Ratio | null => {
  if (!a) return null;
  const items = (a.order.length ? a.order : Object.keys(a.results)).filter(keep);
  return items.length ? { right: items.filter((i) => a.results[i] === true).length, of: items.length } : null;
};
const ratio = (r: Ratio | null): string | null => (r ? `${r.right} of ${r.of}` : null);
const share = (r: Ratio): number => (100 * r.right) / r.of;
const percent = (r: Ratio): string => `${Math.round(share(r))}%`;
/** Allows for binary rounding of a decimal target. */
const atLeast = (x: number, target: number): boolean => x >= target - 1e-9;

function skill(progress: Progress, type: CardType): SkillEvidence {
  const met = new Set(progress.cards.filter((c) => c.type === type && c.introducedDay !== null).map((c) => c.id));
  const once = new Set<string>(), tested = new Set<string>(), known = new Set<string>();
  for (const r of progress.reviews) {
    if (!met.has(r.cardId)) continue;
    const long = r.gap !== null && r.gap >= KNOWN_GAP_DAYS;
    if (long) tested.add(r.cardId);
    if (r.grade === "good") { once.add(r.cardId); if (long) known.add(r.cardId); }
  }
  return { met: met.size, correctOnce: once.size, known: known.size, tested14: tested.size };
}

/** What was typed on listening cards against what was played. Cards answered before typing existed have no `typed`; an empty one means "couldn't tell". */
export function heardWords(progress: Progress, course: Course, sessionId?: string): Evidence["heard"] {
  const card = new Map(progress.cards.filter((c) => c.type === "ear").map((c) => [c.id, c.entryId])), word = new Map(course.entries.map((e) => [e.id, e.readings[0]!]));
  const count = new Map<Slip, number>();
  let right = 0, of = 0;
  for (const r of progress.reviews) {
    const reading = word.get(card.get(r.cardId) ?? "");
    if (r.typed === undefined || !reading || (sessionId && r.sessionId !== sessionId)) continue;
    const c = checkHeard(r.typed, reading);
    of += 1;
    if (c.correct) right += 1;
    else if (r.typed) for (const s of slips(c.marks)) count.set(s, (count.get(s) ?? 0) + 1);
  }
  return of ? { ratio: { right, of }, slips: [...count].map(([slip, words]) => ({ slip, words })).sort((a, b) => b.words - a.words) } : null;
}

/** Words typed right in a word check. Only words that were typed: the test had no typing at first. */
export function typedWords(a: Assessment | undefined, course: Course, only?: string[]): Ratio | null {
  const list = Object.entries(a?.typed ?? {}).flatMap(([id, text]) => { const e = course.entries.find((x) => x.id === id); return e && (!only || only.includes(id)) ? [checkHeard(text, e.readings[0]!).correct] : []; });
  return a?.finishedAt && list.length ? { right: list.filter(Boolean).length, of: list.length } : null;
}
export const lineKey = (i: number) => `line${i}`;
/** Sounds typed right in the lines of an unseen dialogue. Extra sounds count against the line they are in. */
export function typedLines(a: Assessment | undefined, d: Dialogue): Ratio | null {
  if (!a?.finishedAt || !a.typed) return null;
  const all = d.lines.map((l, i) => checkDictation(a.typed![lineKey(i)] ?? "", l.kana));
  return { right: all.reduce((n, x) => n + x.right, 0), of: all.reduce((n, x) => n + x.total, 0) };
}

/** The section 10 measures and the separate skill counts. `day` is today's study day. */
export function evidence(progress: Progress, course: Course, day: Day): Evidence {
  const start = pilotStart(progress);
  const pilotDay = start === null ? null : Math.max(1, diffDays(start, day) + 1);
  const pilotOver = pilotDay !== null && pilotDay > PILOT_DAYS;
  const inPilot = start === null ? [] : progress.sessions.filter((s) => s.date < addDays(start, PILOT_DAYS));
  const completed = inPilot.filter((s) => s.completed);

  const row = (m: Omit<Measure, "status" | "open">, met: boolean | null, open: boolean): Measure => ({ ...m, status: met === null ? "no data yet" : met ? "met" : "not met", open });

  const lengths = completed.map(activeSeconds).sort((a, b) => a - b);
  const mid = lengths.length >> 1;
  const medianLength = lengths.length === 0 ? null : lengths.length % 2 ? lengths[mid]! : (lengths[mid - 1]! + lengths[mid]!) / 2;

  const words = score(finished(progress, "final-audio"));
  const dialogueA = score(finished(progress, "base-dialogue")), dialogueB = score(finished(progress, "final-dialogue"));
  const voice0 = score(finished(progress, "base-pairs")), voice15 = score(finished(progress, "final-pairs"));
  const wrong = new Set(progress.issues.map((i) => i.ref)).size;

  const measures: Measure[] = [
    row({
      id: "sessions", label: "Sessions completed", target: "10 of 14", ifMissed: "Shorten the session before adding anything.",
      value: start === null ? null : `${completed.length} of ${PILOT_DAYS}`,
      basis: start === null ? null : pilotOver ? `${inPilot.length} started in 14 days` : `${inPilot.length} started, day ${pilotDay} of 14`,
      ...(start === null ? {} : { result: { right: completed.length, of: PILOT_DAYS } }),
    }, start === null ? null : completed.length >= 10, !pilotOver),
    row({
      id: "length", label: "Median session length", target: "30 minutes or less", ifMissed: "Cut the last practice block first.",
      value: medianLength === null ? null : `${(medianLength / 60).toFixed(1)} minutes`, basis: medianLength === null ? null : `${completed.length} completed ${completed.length === 1 ? "session" : "sessions"}, active time`,
    }, medianLength === null ? null : medianLength <= 1800, !pilotOver),
    row({
      id: "words", label: "Words from sessions 1 to 7, heard in the last tests", target: "80%", ifMissed: "Lower the new prompts and check the audio quality.",
      value: words && percent(words), basis: words && `${ratio(words)} words`, ...(words ? { result: words } : {}),
    }, words && atLeast(share(words), 80), !words),
    row({
      id: "dialogue", label: "Unseen dialogue B", target: "7 of 10, and at least 2 more than dialogue A", ifMissed: "More dialogue, fewer cards.",
      value: ratio(dialogueB), basis: dialogueB && (dialogueA ? `Dialogue A was ${ratio(dialogueA)}` : "Dialogue A was not taken"),
      ...(dialogueA ? { baseline: dialogueA } : {}), ...(dialogueB ? { result: dialogueB } : {}),
    }, dialogueB && dialogueA && atLeast(share(dialogueB), 70) && dialogueB.right - dialogueA.right >= 2, !dialogueB),
    row({
      id: "voice", label: "Held-out voice, 160 trials", target: "10 points above day 0, or 85%", ifMissed: "Get human recordings.",
      value: voice15 && percent(voice15), basis: voice15 && `${ratio(voice15)} trials${voice0 ? `, day 0 was ${percent(voice0)}` : ", no day 0 result"}`,
      ...(voice0 ? { baseline: voice0 } : {}), ...(voice15 ? { result: voice15 } : {}),
    }, voice15 && (atLeast(share(voice15), 85) || (voice0 ? atLeast(share(voice15) - share(voice0), 10) : null)), !voice15),
    row({
      id: "content", label: "Wrong content found", target: "2 items or fewer", ifMissed: "Fix the checks before adding words.",
      value: start === null && wrong === 0 ? null : `${wrong} ${wrong === 1 ? "item" : "items"}`, basis: start === null && wrong === 0 ? null : "Items you reported",
    }, start === null && wrong === 0 ? null : wrong <= 2, !pilotOver),
  ];

  const contrasts = [...new Set(course.pairs.map((p) => p.contrast))].map((contrast) => {
    const ids = new Set(course.pairs.filter((p) => p.contrast === contrast).map((p) => p.id));
    const of = (id: AssessmentId) => score(finished(progress, id), (item) => ids.has(item.split("/")[0]!));
    const recent = contrastAccuracy(progress.trials, contrast);
    return { contrast, training: recent.total ? { right: recent.correct, of: recent.total } : null, before: of("base-pairs"), after: of("final-pairs") };
  });
  const asked = progress.sessions.flatMap((s) => s.questions ?? []);
  return {
    pilotStart: start, pilotDay, pilotOver, measures,
    heard: heardWords(progress, course), listening: skill(progress, "ear"), reading: skill(progress, "eye"), speaking: skill(progress, "say"), contrasts,
    dialogueQuestions: asked.length ? { right: asked.reduce((n, q) => n + q.correct, 0), of: asked.reduce((n, q) => n + q.total, 0) } : null,
  };
}
/** A dialogue that was not heard twice is not a fair result, and says so wherever it is shown. */
export const skippedNote = (a: Assessment | undefined): string | null => (a?.choices?.skipped ? `The sound failed: you heard this conversation ${a.choices.listens ?? 0} of 2 times, so the result says less.` : null);
