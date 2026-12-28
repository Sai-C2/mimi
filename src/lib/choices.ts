import type { Course, Entry } from "../types.ts";
import { morae, toHiragana } from "./kana.ts";
import { rng, shuffle } from "./rng.ts";

/** The number of meanings to choose from. "I don't know" stands beside them, so nobody has to guess. */
export const OPTIONS = 4;

/** Words that answer the same kind of question. A wrong choice from the same group cannot be ruled out without knowing the word. */
const GROUPS = [
  "w002 w006 w009 w017 w021 w025 w028 w049 w065 w098", // places
  "w001 w022 w088 w091 w100", // people
  "w004 w012 w052 w083 w089 w094 w048", // times
  "w010 w018 w026 w034 w050 w054 w057 w059 w061 w071 w076 w077 w078 w096 w097", // things
  "w016 w023 w024 w068 w069 w070", // positions
  "w003 w005 w007 w008 w013 w014 w015 w019 w020 w027 w043 w044 w045 w046 w047 w051 w055 w056 w062 w063 w066 w067 w072", // actions
  "w029 w030 w031 w032 w033 w035 w037 w038 w040 w041 w053 w073 w080 w082 w085 w087 w092 w093 w039 w084", // qualities
  "w011 w036 w042 w058 w060 w064 w074 w075 w079 w081 w086 w090 w095 w099", // ideas and activities
].map((g) => new Set(g.split(" ")));
/** Meanings that differ on paper but would both be fair answers: 食堂 and レストラン. */
const ALIKE = [["w009", "w049"], ["w006", "w065"]];

const glosses = (e: Entry) => e.meaning.toLowerCase().replace(/\(.*?\)/g, "").split(",").map((g) => g.trim().replace(/^to (be )?/, "")).filter(Boolean);
/** Whether two words share a meaning, so that one of them would be a second right answer. */
export function clash(a: Entry, b: Entry): boolean {
  const mine = new Set(glosses(a));
  return a.id === b.id || glosses(b).some((g) => mine.has(g)) || ALIKE.some((p) => p.includes(a.id) && p.includes(b.id));
}
/** How much two words sound alike, from 0 to 1. A word that sounds similar is a wrong choice worth hearing the difference for. */
function alike(a: Entry, b: Entry): number {
  const [x, y] = [a, b].map((e) => morae(toHiragana(e.readings[0] ?? ""))) as [string[], string[]];
  return x.filter((m, i) => m === y[i]).length / Math.max(1, x.length, y.length);
}

/** The right word and three wrong ones, in a mixed order. The same `seed` always gives the same choices, so reopening a test changes nothing. */
export function meaningOptions(course: Course, entry: Entry, seed: string): Entry[] {
  const random = rng(`${seed}.${entry.id}`), group = GROUPS.find((g) => g.has(entry.id));
  const near = course.entries.filter((e) => !clash(e, entry))
    .map((e) => ({ e, score: (group?.has(e.id) ? 2 : 0) + (e.pos === entry.pos ? 1 : 0) + 2 * alike(e, entry) + 1.5 * random() }))
    .sort((a, b) => b.score - a.score);
  const wrong: Entry[] = [];
  for (const { e } of near) { if (wrong.length === OPTIONS - 1) break; if (!wrong.some((w) => clash(w, e))) wrong.push(e); }
  return shuffle([entry, ...wrong], random);
}
