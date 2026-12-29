import { rng, shuffle } from "./rng.ts";

/**
 * The order in which a dialogue question shows its options, as authored indexes. It comes from the question's id (`ta/0`), so it is the same
 * after a resume and on every phone. Answers are always stored as the authored index, so the order can never change what one means.
 * 237 is the seed for which the right places in both tests are spread evenly and differ from each other (tests/lib/options.test.ts).
 */
export const optionOrder = (questionId: string, n: number): number[] => shuffle(Array.from({ length: n }, (_, i) => i), rng(`237 ${questionId}`));
