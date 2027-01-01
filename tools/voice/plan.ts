/** Says for each course item which finished sound it is made from. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { recordingFile } from "../../content/source/recordings.ts";
import { SPEECH, SPEECH_MODEL, SPEECH_VOICES, speechFile, type Speech } from "../../content/source/speech.ts";
import type { AudioItem } from "../content/sentences.ts";
import type { Bright } from "./dsp.ts";

/** Bump when trimming, levelling or encoding changes, so every clip is rebuilt. */
export const RECIPE = 3;
export const TARGET_LUFS = -18;
/** How recordings of people are cut and saved. They keep more of the natural fade at the end than computer voices, and twice the data rate, because they were already compressed once. */
export const PEOPLE = { /** Everything below this many Hz is taken away: no voice reaches it. */ clean: 55, /** Bump when deepClean changes. */ cleaning: 5, below: 46, /** Longest breath kept before the word, in seconds. */ breath: 0.04, lead: 0.05, tail: 0.12, kbps: 128, /** Most that a clip may stay under the common loudness, in LU. */ quieter: 1.2, limiter: "soft, 14 passes" } as const;
/** The voices of speech.ts are cut and levelled in the same way. They were never compressed, so less data is enough. */
export const SPEAKING = { ...PEOPLE, clean: undefined, cleaning: undefined, /** Bump when softEnd changes. */ softEnd: 7, kbps: 96 } as const;
/**
 * These voices are clear in a few loud vowels and dull in the rest, so a shelf does not help them enough. Each moment gets back a part of what it lacks. `usual` lies between the voice of the pair test, which the owner called a lot better, and the recorded people.
 * With a share of 0.75 and quiet sounds lifted too, a recogniser began to take n for d, so quiet moments are left alone now (see fillIn). A loud n or m is still lifted with the vowels.
 */
const FILLED: Bright = { shelves: [], hiss: -7, lack: { usual: [-21, -29, -32, -34], share: 0.7, most: 16 } };
/**
 * Voices that came out duller than people. These shelves bring their voiced sounds near the level of the recorded people above 2 kHz (measured per band, see docs/QA-REPORT.md).
 * A hiss is not lifted, and one that is sharper than in any recording of a person is turned down to -7 dB. The shelves are the same for every sound of a voice, so they cannot give away which word of a pair is said. The voice of the pair test is left as it is.
 */
export const BRIGHT: Record<string, Bright> = {
  f1: { shelves: [[1800, 4]], hiss: -7 }, f2: { shelves: [[1800, 5], [4500, 4]], hiss: -7 }, m1: { shelves: [[7000, 8]], hiss: -7 },
  s1: { shelves: [[1800, 3]], hiss: -7 }, s2: FILLED, s3: FILLED, ta1: FILLED, ta2: FILLED, ta3: FILLED,
};
type Way = (typeof PEOPLE | typeof SPEAKING) & { bright?: Bright };
const VOWEL_OF: [string, string][] = [["ア", "アカガサザタダナハバパマヤラワァャ"], ["イ", "イキギシジチニヒビピミリィ"], ["ウ", "ウクグスズツヌフブプムユルゥュヴ"], ["エ", "エケゲセゼテデネヘベペメレェ"], ["オ", "オコゴソゾトドノホボポモヨロヲォョ"]];
const vowelOf = (c: string) => VOWEL_OF.find(([, all]) => all.includes(c))?.[0] ?? "";
export const katakana = (s: string): string => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

/** Notation for one word with a forced drop. おう is said おお and ー repeats the vowel. No vowel is devoiced. */
export function pairNotation(kana: string, accent: number): string {
  const said: string[] = [];
  for (const c of katakana(kana)) {
    const before = vowelOf(said.at(-1)?.at(-1) ?? "");
    if ("ァィゥェォャュョ".includes(c)) said[said.length - 1] += c;
    else said.push(c === "ー" ? before : c === "ウ" && before === "オ" ? "オ" : c === "イ" && before === "エ" ? "エ" : c);
  }
  const at = accent === 0 ? said.length : accent;
  if (at > said.length) throw new Error(`accent ${accent} is outside ${kana}`);
  return said.map((m, i) => m + (i + 1 === at ? "'" : "")).join("");
}
export type Job = { item: AudioItem; notation: string; key: string; /** A finished sound to cut and level. */ source: { file: URL; as: Way; asks?: [number, number][] } };

/** Every sound is a file in content/source. */
export function makeJobs(items: AudioItem[], speech: Record<string, Speech> = SPEECH): Job[] {
  return items.map((item) => {
    // The source file's own hash is part of the key, so a replaced file is cut again.
    const from = (file: URL, as: Way, asks?: [number, number][]): Job => ({ item, notation: item.accent === undefined ? katakana(item.kana) : pairNotation(item.kana, item.accent), source: { file, as, ...(asks && { asks }) }, key: hash([createHash("sha256").update(readFileSync(file)).digest("hex"), as, ...(asks ? [asks] : [])]) });
    if (item.recording) return from(recordingFile(item.recording), PEOPLE);
    if (!(item.voiceKey in SPEECH_VOICES)) throw new Error(`${item.id}: unknown voice ${item.voiceKey}`);
    const s = speech[item.id];
    if (!s || s.text !== item.text || s.voice !== item.voiceKey || s.speed !== item.speed) throw new Error(`${item.id}: ${s ? `the sound in content/source/speech says ${s.text} (${s.voice}, ${s.speed}×), the course wants ${item.text} (${item.voiceKey}, ${item.speed}×)` : "no sound in content/source/speech"}. Make it with tools/voice/irodori.py`);
    return from(speechFile(s.file), item.voiceKey in BRIGHT ? { ...SPEAKING, bright: BRIGHT[item.voiceKey]! } : SPEAKING, s.asks);
  });
}
const hash = (parts: unknown[]) => createHash("sha256").update(JSON.stringify([SPEECH_MODEL, RECIPE, TARGET_LUFS, ...parts])).digest("hex").slice(0, 24);

export type LockItem = {
  key: string; file: string; ms: number; bytes: number; sha256: string; voice: string; reading: string; notation: string;
  /** Where each question starts and ends in the finished clip, in seconds. */ asks?: [number, number][];
};
export type Lock = { engine: string; recipe: number; items: Record<string, LockItem> };
