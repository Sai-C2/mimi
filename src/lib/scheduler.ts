import { createEmptyCard, fsrs, generatorParameters, Rating, type Card as FsrsCard, type State } from "ts-fsrs";
import type { Card, CardType, Course, Day, Dialogue, Entry, FsrsState, Grade, Progress, Review } from "../types.ts";
import { checkHeard } from "./answer.ts";
import { addDays, diffDays, noonUtc } from "./days.ts";
import { completedCount, nextDialogue, withClosed } from "./journey.ts";

/**
 * ts-fsrs 5.4.2, target retention 0.9, no short-term steps, no fuzz (spec section 3).
 * It only sees noon UTC of a study day, so intervals are whole study days and clock time never matters.
 */
const engine = fsrs(generatorParameters({ request_retention: 0.9, enable_short_term: false, enable_fuzz: false }));

export const REVIEW_BLOCK_SECONDS = 540;
export const START_NEW = 3;
export const MAX_NEW = 7;
export const DEFAULT_SECONDS = 8;
export const KNOWN_GAP_DAYS = 14;
/** Planning figure for one new prompt, including typing what was heard and reading the explanation. Only used to estimate a day's load. */
const NEW_PROMPT_SECONDS = 40;
const NEW_BLOCK_SECONDS = 180;

export const cardId = (entryId: string, type: CardType): string => `${entryId}:${type}`;
/** One review per card per session. A duplicate add in the database then aborts the whole write. */
export const reviewId = (sessionId: string, card: string): string => `${sessionId}:${card}`;
const later = (a: Day, b: Day | null): Day => (b !== null && b > a ? b : a);

/* ───────── One card ───────── */

export function newCard(entry: Pick<Entry, "id">, type: CardType, unlockDay: Day, nowIso: string): Card {
  return { id: cardId(entry.id, type), entryId: entry.id, type, fsrs: null, suspended: false, unlockedAt: nowIso, unlockDay, introducedDay: null, lastDay: null, dueDay: null };
}
function toFsrs(s: FsrsState): FsrsCard {
  return {
    due: new Date(s.due), stability: s.stability, difficulty: s.difficulty, elapsed_days: 0, scheduled_days: s.scheduled_days,
    learning_steps: 0, reps: s.reps, lapses: s.lapses, state: s.state as State, last_review: s.last_review ? new Date(s.last_review) : undefined,
  };
}
/** Wrong = Again, right = Good. Those are the only two grades, and Mimi gives them. */
export function applyGrade(card: Card, grade: Grade, day: Day): Card {
  // Flying west can put the phone a study day behind the last review. Time never runs backwards for a card.
  const on = later(day, card.lastDay);
  const now = noonUtc(on);
  const { card: next } = engine.next(card.fsrs ? toFsrs(card.fsrs) : createEmptyCard(now), now, grade === "good" ? Rating.Good : Rating.Again);
  const interval = Math.max(1, Math.round(next.scheduled_days));
  const dueDay = addDays(on, interval);
  return {
    ...card, introducedDay: card.introducedDay ?? on, lastDay: on, dueDay,
    fsrs: {
      due: noonUtc(dueDay).toISOString(), stability: next.stability, difficulty: next.difficulty, scheduled_days: interval,
      reps: next.reps, lapses: next.lapses, state: next.state, last_review: now.toISOString(),
    },
  };
}
/** Predicted chance of recalling the card on this day. 0 for a card that was never shown. */
export function recall(card: Card, day: Day): number {
  if (!card.fsrs) return 0;
  return engine.get_retrievability(toFsrs(card.fsrs), noonUtc(later(day, card.lastDay)), false);
}
/** Compares dates only. */
export function isDue(card: Card, day: Day): boolean {
  return !card.suspended && card.introducedDay !== null && card.dueDay !== null && card.dueDay <= day;
}
/** The stored review for one showing. Call it with the card as it was before applyGrade. */
export function makeReview(card: Card, info: { sessionId: string; day: Day; at: string; grade: Grade; ms: number; replays: number; typed?: string }): Review {
  const { sessionId, day, at, grade, ms, replays, typed } = info;
  return {
    id: reviewId(sessionId, card.id), cardId: card.id, at, grade, ms, replays, ...(typed === undefined ? {} : { typed }),
    day, gap: card.lastDay === null ? null : Math.max(0, diffDays(card.lastDay, day)), first: card.introducedDay === null, sessionId,
  };
}

/* ───────── Siblings ───────── */

/**
 * Sibling cards created by this pass. The pass must be on a later day than the card's introduction, and the
 * sibling opens on the next study day, so one word never shows two cards on one day.
 * `card` may be the card before or after applyGrade.
 */
export function unlockAfter(card: Card, entry: Entry, review: Review, cards: Card[], nowIso: string): Card[] {
  if (review.grade !== "good" || review.first || card.introducedDay === null || review.day <= card.introducedDay) return [];
  const next: CardType | null = card.type === "ear" ? (entry.hasKanji ? "eye" : entry.active ? "say" : null) : card.type === "eye" && entry.active ? "say" : null;
  if (!next || cards.some((c) => c.id === cardId(entry.id, next))) return [];
  return [newCard(entry, next, addDays(review.day, 1), nowIso)];
}
/** Entries that already had a card shown on this study day. */
function shownOn(cards: Card[], reviews: Review[], day: Day): Set<string> {
  const shown = new Set<string>();
  for (const c of cards) if (c.lastDay !== null && c.lastDay >= day) shown.add(c.entryId);
  const today = new Set<string>();
  for (const r of reviews) if (r.day === day) today.add(r.cardId);
  if (today.size > 0) for (const c of cards) if (today.has(c.id)) shown.add(c.entryId);
  return shown;
}
/** Today's reviews: one card per word, lowest predicted recall first. What does not fit waits for tomorrow. */
export function dueList(cards: Card[], reviews: Review[], day: Day): Card[] {
  const shown = shownOn(cards, reviews, day);
  const ranked = cards.filter((c) => isDue(c, day) && !shown.has(c.entryId)).map((c) => ({ c, p: recall(c, day) }))
    .sort((a, b) => a.p - b.p || (a.c.dueDay! < b.c.dueDay! ? -1 : a.c.dueDay! > b.c.dueDay! ? 1 : 0) || (a.c.id < b.c.id ? -1 : 1));
  const seen = new Set<string>();
  return ranked.filter(({ c }) => !seen.has(c.entryId) && seen.add(c.entryId)).map(({ c }) => c);
}

/* ───────── Workload control ───────── */

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};
/**
 * Median seconds over the last 100 reviews, leaving out any over 60 seconds. 8 seconds until ten valid timings exist.
 * First showings are left out: they are new prompts, include reading the explanation and have their own three minutes.
 */
export function medianSeconds(reviews: Review[]): number {
  const last = reviews.filter((r) => !r.first).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, 100);
  const valid = last.map((r) => r.ms / 1000).filter((s) => s > 0 && s <= 60);
  return valid.length < 10 ? DEFAULT_SECONDS : median(valid);
}
/** Spec section 3, workload rules 1 to 5. The reasons are shown to the learner. */
export function newLimit(progress: Progress, day: Day): { limit: number; ceiling: number; reason?: string } {
  const seconds = medianSeconds(progress.reviews);
  // Rule 3. The small term keeps 540 / (10 × 9) at 6 when the median is a rounded measurement.
  const ceiling = Math.min(MAX_NEW, Math.floor(REVIEW_BLOCK_SECONDS / (10 * seconds) + 1e-9));
  // Rule 4. Counts the cards that can be shown today: a sibling that must wait costs nothing today.
  if (dueList(progress.cards, progress.reviews, day).length * seconds > REVIEW_BLOCK_SECONDS) {
    return { limit: 0, ceiling, reason: "Reviews would take more than nine minutes today, so there are no new prompts." };
  }
  if (ceiling < 1) return { limit: 0, ceiling, reason: "Each review is taking close to a minute, so there are no new prompts today." };
  // Rules 1 and 2. Rule 5 needs no code: nothing is reset after an absence.
  const earned = START_NEW + Math.floor(completedCount(progress) / 3);
  return { limit: Math.min(earned, ceiling), ceiling };
}

const wordIds = (d: Dialogue): string[] => d.lines.flatMap((l) => l.tokens.flatMap((t) => (t.word ? [t.word] : [])));
/** Words already known by ear on day 0: the meaning was right and, since Mimi asks for it, the sound was typed right too. A lucky choice alone does not take a word out of the course. */
export function heardOnDayZero(progress: Progress, course: Pick<Course, "entries">): Set<string> {
  const base = progress.assessments.find((a) => a.id === "base-audio");
  const heard = (id: string) => { const typed = base?.typed?.[id], entry = course.entries.find((e) => e.id === id); return typed === undefined || (!!entry && checkHeard(typed, entry.readings[0]!).correct); };
  return new Set(Object.entries(base?.results ?? {}).filter(([id, ok]) => ok && heard(id)).map(([id]) => id));
}
/** Words that still can be introduced, in teaching order: today's dialogue, then the dialogues after it, then the rest. */
export function unseenWords(progress: Progress, course: Course, dialogueId: string): Entry[] {
  const heard = heardOnDayZero(progress, course);
  const ear = new Map(progress.cards.filter((c) => c.type === "ear").map((c) => [c.entryId, c]));
  const open = new Map(course.entries.filter((e) => {
    const c = ear.get(e.id);
    return !heard.has(e.id) && (!c || (c.introducedDay === null && !c.suspended));
  }).map((e) => [e.id, e]));
  const start = Math.max(0, course.dialogues.findIndex((d) => d.id === dialogueId));
  const order = [...course.dialogues.slice(start), ...course.dialogues.slice(0, start)];
  const out: Entry[] = [];
  const take = (id: string) => { const e = open.get(id); if (e) { out.push(e); open.delete(id); } };
  for (const d of order) {
    wordIds(d).forEach(take);
    for (const e of course.entries) if (e.lesson === d.lesson) take(e.id);
  }
  for (const e of course.entries) take(e.id);
  return out;
}
/**
 * Today's new prompts. Unlocked eye and say cards come first, but at least one prompt is a new word.
 * A word with a card due today is left alone, so siblings never meet. Returned ear cards may not be stored yet.
 */
export function planNew(progress: Progress, course: Course, day: Day, dialogueId: string): { cards: Card[]; limit: number; reason?: string } {
  const { limit, reason } = newLimit(progress, day);
  if (limit === 0) return { cards: [], limit, ...(reason ? { reason } : {}) };
  const entries = new Set(course.entries.map((e) => e.id));
  const busy = shownOn(progress.cards, progress.reviews, day);
  for (const c of progress.cards) if (isDue(c, day)) busy.add(c.entryId);
  const unlocked = progress.cards
    .filter((c) => c.type !== "ear" && !c.suspended && c.introducedDay === null && c.unlockDay <= day && entries.has(c.entryId) && !busy.has(c.entryId))
    .sort((a, b) => (a.unlockDay < b.unlockDay ? -1 : a.unlockDay > b.unlockDay ? 1 : a.id < b.id ? -1 : 1));
  const words = unseenWords(progress, course, dialogueId).filter((e) => !busy.has(e.id));
  const cards: Card[] = [];
  const used = new Set<string>();
  for (const c of unlocked) {
    if (cards.length >= limit - (words.length > 0 ? 1 : 0)) break;
    if (!used.has(c.entryId)) { cards.push(c); used.add(c.entryId); }
  }
  const nowIso = noonUtc(day).toISOString();
  const fresh = words.slice(0, limit - cards.length).map((e) => progress.cards.find((c) => c.id === cardId(e.id, "ear")) ?? newCard(e, "ear", day, nowIso));
  // Unlocked cards have priority, but the first new word goes second, so the three minute stop cannot cut it off.
  if (fresh.length > 0) cards.splice(1, 0, fresh.shift()!);
  cards.push(...fresh);
  return { cards, limit, ...(words.length === 0 ? { reason: "No unseen words are left in this course." } : {}) };
}
/** "Known" is a pass after a gap of 14 days or more. A single right answer is not enough. */
export function isKnown(id: string, reviews: Review[]): boolean {
  return reviews.some((r) => r.cardId === id && r.grade === "good" && r.gap !== null && r.gap >= KNOWN_GAP_DAYS);
}
/** Estimated load for a day: reviews (one per word), new prompts, and whole minutes for both blocks. A session still open from an earlier day counts as closed. */
export function workload(progress: Progress, course: Course, day: Day): { due: number; fresh: number; minutes: number } {
  const p = withClosed(progress, day);
  const due = dueList(p.cards, p.reviews, day).length;
  const fresh = planNew(p, course, day, nextDialogue(p, course).dialogueId).cards.length;
  const seconds = Math.min(REVIEW_BLOCK_SECONDS, due * medianSeconds(p.reviews)) + Math.min(NEW_BLOCK_SECONDS, fresh * NEW_PROMPT_SECONDS);
  return { due, fresh, minutes: Math.ceil(seconds / 60) };
}
