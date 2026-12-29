import type { Course, Entry } from "../types.ts";
import { morae, toHiragana } from "./kana.ts";
import { rng, shuffle } from "./rng.ts";

/** The number of meanings to choose from. "I don't know" stands beside them, so nobody has to guess. */
export const OPTIONS = 4;

/**
 * Words of one kind. The wrong choices come from the word's own kind, so the kind never gives the answer away.
 * Words after + only fill up a small kind and have their own elsewhere.
 */
const KINDS = [
  "w010 w048 w054 w057", // food and meals
  "w004 w012 w052 w083 w089 w094", // times
  "w001 w022 w088 w091 w100", // people
  "w002 w097 w098 + w010", // nature
  "w006 w009 w017 w021 w025 w028 w049 w065", // buildings and rooms
  "w016 w023 w024 w068 w069 w070", // positions
  "w018 w050 w076 w077 w096", // vehicles and machines
  "w026 w034 w059 w061 w071 w078", // things to carry
  "w011 w079 w090 + w026 w059 w078", // things to watch, play and read
  "w036 w064 w074 w081 w086", // ideas
  "w042 w058 w060 w075 w095 w099", // activities
  "w003 w005 w015 w045 w046 w047 w051 w067", // moving
  "w007 w008 w013 w014 w055 w056 w062 w063 w066 w072", // actions
  "w019 w020 w027 w043 w044 + w062", // states and changes
  "w029 w030 w031 w032 w033 w035 w037 w038 w040 w041 w053 w073 w080 w082 w085 w092 w093", // qualities
  "w039 w084 + w016 w068 w094", // adverbs
  "w087 + w037 w040 w053 w080 w082", // how something is: 大丈夫 beside 丈夫, which sounds almost the same
].map((k) => { const [own, fill] = k.split(" + ").map((x) => x.split(" ")); return { own: new Set(own), all: new Set([...own!, ...(fill ?? [])]) }; });
/** Meanings that differ on paper but would both be fair answers: 食堂 and レストラン. */
const ALIKE = [
  ["w009", "w049"], ["w006", "w065"], ["w034", "w061"], ["w011", "w079"], ["w058", "w095"], // restaurants, home, bags, film, study
  ["w015", "w005"], ["w015", "w045"], ["w015", "w046"], ["w051", "w045"], ["w013", "w027"], // go and go out, home, into; come and return; "I see"
  ["w053", "w082"], ["w053", "w037"], ["w085", "w037"], // hard work, hard material
];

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
  const random = rng(`${seed}.${entry.id}`), kind = KINDS.find((k) => k.own.has(entry.id))?.all;
  // The kind comes first, then the part of speech, for words that are not in the table yet. Sound and chance only choose among those.
  const near = course.entries.filter((e) => !clash(e, entry))
    .map((e) => ({ e, score: (kind?.has(e.id) ? 20 : 0) + (e.pos === entry.pos ? 10 : 0) + 2 * alike(e, entry) + 1.5 * random() }))
    .sort((a, b) => b.score - a.score);
  const wrong: Entry[] = [];
  for (const { e } of near) { if (wrong.length === OPTIONS - 1) break; if (!wrong.some((w) => clash(w, e))) wrong.push(e); }
  return shuffle([entry, ...wrong], random);
}
