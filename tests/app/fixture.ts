/** A small course for store tests. Never shipped. */
import type { Course, Dialogue, Entry, Sentence, Seg } from "../../src/types.ts";

const sentence = (id: string, ja: string, kana: string): Sentence => ({ segs: [{ t: ja, r: kana }], tokens: [{ segs: [{ t: ja, r: kana }] }], ja, kana, en: `EN ${id}`, origin: "ai", sourceRef: "fixture", audio: `example/${id}` });
const entry = (id: string, lesson: number, written: string, reading: string, over: Partial<Entry> = {}): Entry => {
  const hasKanji = /\p{Script=Han}/u.test(written);
  const segs: Seg[] = hasKanji ? [{ t: written, r: reading }] : [{ t: written }];
  return {
    id, written, readings: [reading], segs, pos: "noun", origin: "wago", meaning: `meaning ${id}`, context: `context ${id}`, example: sentence(id, `${written}です`, `${reading}です`),
    audio: { word: [`word/${id}/f1`, `word/${id}/m2`], example: `example/${id}` }, active: false, lesson, hasKanji, jmdict: { seq: 1, sense: 0 }, checks: {}, ...over,
  };
};
const KANJI = ["海", "山", "川", "水", "火", "木", "金", "土", "空"];
const KANA = ["うみ", "やま", "かわ", "みず", "ひ", "き", "かね", "つち", "そら"];

const dialogue = (id: string, lesson: number, questions = 3): Dialogue => ({
  id, lesson, title: `Dialogue ${id}`, setting: "Fixture", register: "Polite", speakers: { a: { name: "A", voice: "f1" }, b: { name: "B", voice: "m1" } },
  lines: [0, 1, 2].map((i) => ({ ...sentence(`${id}-${i}`, `海${i}`, `うみ${i}`), speaker: i % 2 ? "b" : "a", audio: `line/${id}/${i}`, slow: `slow/${id}/${i}` })),
  questions: Array.from({ length: questions }, (_, i) => ({ q: `Q${i}`, options: ["x", "y", "z"], answer: i % 3, why: "because" })),
  gaps: [0, 1, 2, 3, 4].map((i) => ({ before: [{ t: "海" , r: "うみ" }], after: [{ t: "です" }], options: ["に", "で", "を"], optionReadings: ["に", "で", "を"], answer: i % 3, full: { ...sentence(`${id}-g${i}`, "海です", "うみです"), audio: `gap/${id}/${i}` }, why: "because" })),
});

export function fixtureCourse(contentVersion = "fixture-1"): Course {
  const yoyaku = entry("w000", 1, "予約", "よやく", { active: true, origin: "kango", meaning: "reservation, booking" });
  const entries = [yoyaku];
  for (let lesson = 1; lesson <= 7; lesson++) for (let i = 0; i < 9; i++) entries.push(entry(`w${lesson}${i}0`, lesson, KANJI[i], KANA[i]));
  const contrasts = ["voicing", "long", "sokuon", "nasal", "ra-na"] as const;
  return {
    contentVersion, entries, dialogues: [1, 2, 3, 4, 5, 6, 7].map((n) => dialogue(`d${n}`, n)), tests: { a: dialogue("ta", 0, 10), b: dialogue("tb", 0, 10) },
    pairs: contrasts.flatMap((c) => Array.from({ length: 8 }, (_, i) => ({ id: `${c}-${i + 1}`, contrast: c, a: { kana: "てんき", written: "天気", meaning: "weather", accent: 1 }, b: { kana: "でんき", written: "電気", meaning: "electricity", accent: 1 }, samePitch: true }))),
    credits: [],
  };
}
