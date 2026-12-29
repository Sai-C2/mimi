import { TRAIN_VOICES, type Contrast, type Course, type Trial, type VoiceId } from "../types.ts";
import { rng, shuffle } from "./rng.ts";

export const TASK_TRIALS = 40;
export const TEST_TRIALS_PER_CONTRAST = 32;
/** How many of the latest answers per contrast decide which one is weakest. */
const RECENT = 24;
export type PlannedTrial = { pairId: string; contrast: Contrast; side: "a" | "b"; voice: VoiceId };

/** Recent training accuracy per contrast. Test trials never count, so the held-out voice cannot steer practice. */
export function contrastAccuracy(trials: Trial[], contrast: Contrast): { correct: number; total: number } {
  const last = trials.filter((t) => !t.heldOut && t.contrast === contrast).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, RECENT);
  return { correct: last.filter((t) => t.correct).length, total: last.length };
}
/** n items split as evenly as possible over the options, in random order. */
function balanced<T>(options: readonly T[], n: number, random: () => number): T[] {
  const order = shuffle(options, random);
  return shuffle(Array.from({ length: n }, (_, i) => order[i % order.length]!), random);
}
/** Moves items so that no pair comes up three times running. Needs at least two pairs. */
function spread<T>(items: T[], key: (t: T) => string): T[] {
  const out = [...items];
  const run = (i: number) => i >= 2 && key(out[i]!) === key(out[i - 1]!) && key(out[i]!) === key(out[i - 2]!);
  for (let pass = 0; pass < 10; pass += 1) {
    let clean = true;
    for (let i = 2; i < out.length; i += 1) {
      if (!run(i)) continue;
      clean = false;
      for (let step = 1; step < out.length; step += 1) {
        const j = (i + step) % out.length;
        if (key(out[j]!) === key(out[i]!)) continue;
        [out[i], out[j]] = [out[j]!, out[i]!];
        if (!run(i) && ![j, j + 1, j + 2].some((x) => x < out.length && run(x))) break;
        [out[i], out[j]] = [out[j]!, out[i]!];
      }
    }
    if (clean) break;
  }
  return out;
}

/**
 * One practice task of 40 trials in the four training voices, weakest contrast first. The weakest contrasts also get
 * more trials (12, 10, 8, 6, 4 with five contrasts). A contrast with no trials yet ranks as a coin flip.
 * Pass the trials from before the session, so a reload rebuilds the same plan.
 */
export function trialPlan(trials: Trial[], course: Course, seed: number | string): PlannedTrial[] {
  const random = rng(seed);
  const contrasts = [...new Set(course.pairs.map((p) => p.contrast))];
  if (contrasts.length === 0) return [];
  const score = new Map(contrasts.map((c) => { const { correct, total } = contrastAccuracy(trials, c); return [c, (correct + 1) / (total + 2)]; }));
  const ranked = shuffle(contrasts, random).sort((a, b) => score.get(a)! - score.get(b)!);
  // Even counts, so each contrast can have as many first words as second words.
  const weights = ranked.map((_, i) => ranked.length + 1 - i);
  const sum = weights.reduce((a, b) => a + b, 0);
  const counts = weights.map((w) => 2 * Math.floor((TASK_TRIALS * w) / sum / 2));
  for (let i = 0; counts.reduce((a, b) => a + b, 0) < TASK_TRIALS; i += 1) counts[i % counts.length]! += 2;
  return ranked.flatMap((contrast, i) => {
    const n = counts[i]!;
    const pairs = balanced(course.pairs.filter((p) => p.contrast === contrast).map((p) => p.id), n, random);
    const sides = balanced<"a" | "b">(["a", "b"], n, random);
    const voices = balanced(TRAIN_VOICES, n, random);
    return spread(pairs.map((pairId, k) => ({ pairId, contrast, side: sides[k]!, voice: voices[k]! })), (t) => t.pairId);
  });
}

/** Repeats are mixed within blocks of this size, so two plays of one recording stay at least a round less a block apart. */
const BLOCK = 16;
/**
 * The day 0 and day 15 test: 32 trials per contrast in the held-out voice, both words of every pair equally often.
 * Every recording is played once before any is played again, and the second round keeps nearly the same order: with 80 recordings
 * a repeat comes 65 trials later or more. Give the two tests different seeds, so day 15 is not the same list. The ids are the same for every seed.
 */
export function testPlan(course: Course, seed: number | string): string[] {
  const random = rng(seed);
  const rounds: string[][] = [];
  for (const contrast of new Set(course.pairs.map((p) => p.contrast))) {
    const sides = course.pairs.filter((p) => p.contrast === contrast).flatMap((p) => [`${p.id}/a`, `${p.id}/b`]);
    for (let i = 0; i < TEST_TRIALS_PER_CONTRAST; i += 1) (rounds[Math.floor(i / sides.length)] ??= []).push(sides[i % sides.length]!);
  }
  const order = shuffle([...new Set(rounds.flat())], random);
  const items = rounds.flatMap((round, r) => {
    const here = new Set(round), list = order.filter((x) => here.has(x));
    const mixed = r === 0 ? list : Array.from({ length: Math.ceil(list.length / BLOCK) }, (_, b) => shuffle(list.slice(b * BLOCK, (b + 1) * BLOCK), random)).flat();
    return mixed.map((x) => `${x}/${r + 1}`);
  });
  return spread(items, (id) => id.split("/")[0]!);
}
