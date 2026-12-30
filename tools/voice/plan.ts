/** Turns course items into exact speech instructions. No engine calls and no files, so it can be tested alone. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { recordingFile } from "../../content/source/recordings.ts";
import { SPEECH, SPEECH_VOICES, speechFile, type Speech } from "../../content/source/speech.ts";
import { VOICE_ENGINE, VOICES } from "../../content/source/voices.ts";
import type { AudioItem } from "../content/sentences.ts";
import type { Mora, Phrase } from "./engine.ts";
import { PAIR_LENGTHS, PAIR_SOUND } from "./overrides.ts";

/** Bump when trimming, levelling or encoding changes, so every clip is rebuilt. */
export const RECIPE = 3;
export const TARGET_LUFS = -18;
/** How recordings of people are cut and saved. They keep more of the natural fade at the end than computer voices, and twice the data rate, because they were already compressed once. */
export const PEOPLE = { /** Everything below this many Hz is taken away: no voice reaches it. */ clean: 55, /** Bump when deepClean changes. */ cleaning: 5, below: 46, /** Longest breath kept before the word, in seconds. */ breath: 0.04, lead: 0.05, tail: 0.12, kbps: 128, /** Most that a clip may stay under the common loudness, in LU. */ quieter: 1.2, limiter: "soft, 14 passes" } as const;
/** The voices of speech.ts are cut and levelled in the same way. They were never compressed, so less data is enough. */
export const SPEAKING = { ...PEOPLE, clean: undefined, cleaning: undefined, kbps: 96 } as const;
/** Margins around the sound in seconds. */
export const MARGIN = { lead: 0.05, tail: 0.12 } as const;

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
export type Job = {
  item: AudioItem; notation: string; key: string; /** Engine style, pairs only. */ style: number; /** A finished sound to cut and level instead of making one. */ source?: { file: URL; as: typeof PEOPLE | typeof SPEAKING; asks?: [number, number][] };
  /** Minimal pairs: notation of the other word, and the length of the trained sound when set by hand. */ pair?: { side: "a" | "b"; contrast: string; other: string; sameAccent: boolean; sound?: number; pitches?: number[] };
};

/** Pairs are said by the engine with the authored accent. Everything else is a file in content/source. */
export function makeJobs(items: AudioItem[], speech: Record<string, Speech> = SPEECH): Job[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  return items.map((item) => {
    // The source file's own hash is part of the key, so a replaced file is cut again.
    const from = (file: URL, as: typeof PEOPLE | typeof SPEAKING, asks?: [number, number][]): Job => ({ item, style: 0, notation: katakana(item.kana), source: { file, as, ...(asks && { asks }) }, key: hash([createHash("sha256").update(readFileSync(file)).digest("hex"), as, ...(asks ? [asks] : [])]) });
    if (item.recording) return from(recordingFile(item.recording), PEOPLE);
    if (item.voiceKey in SPEECH_VOICES) {
      const s = speech[item.id];
      if (!s || s.text !== item.text || s.voice !== item.voiceKey || s.speed !== item.speed) throw new Error(`${item.id}: ${s ? `the sound in content/source/speech says ${s.text} (${s.voice}, ${s.speed}×), the course wants ${item.text} (${item.voiceKey}, ${item.speed}×)` : "no sound in content/source/speech"}. Make it with tools/voice/irodori.py`);
      return from(speechFile(s.file), SPEAKING, s.asks);
    }
    const voice = VOICES[item.voiceKey];
    if (!voice || item.accent === undefined) throw new Error(`${item.id}: unknown voice ${item.voiceKey}`);
    const [, id, side, v] = item.id.split("/") as [string, string, "a" | "b", string], other = byId.get(`pair/${id}/${side === "a" ? "b" : "a"}/${v}`);
    if (other?.accent === undefined) throw new Error(`${item.id}: the other word is missing`);
    const { seconds: sound, pitches } = PAIR_SOUND[`${id}/${side}/${v}`] ?? {}, notation = pairNotation(item.kana, item.accent);
    const pair = { side, contrast: id.replace(/-\d+$/, ""), other: pairNotation(other.kana, other.accent), sameAccent: other.accent === item.accent, ...(sound !== undefined && { sound }), ...(pitches && { pitches }) };
    return { item, style: voice.style, notation, pair, key: hash([voice.style, notation, item.speed, pair, PAIR_LENGTHS]) };
  });
}
const hash = (parts: unknown[]) => createHash("sha256").update(JSON.stringify([VOICE_ENGINE, RECIPE, TARGET_LUFS, MARGIN, ...parts])).digest("hex").slice(0, 24);

type Slot = { symbol: string; vowel?: Mora; get(): number; set(s: number): void };
const slots = (phrases: Phrase[]): Slot[] => phrases.flatMap((p) => p.moras.flatMap((m) => [
  ...(m.consonant ? [{ symbol: m.consonant, get: () => m.consonant_length!, set: (s: number) => { m.consonant_length = s; } }] : []),
  { symbol: m.vowel, vowel: m, get: () => m.vowel_length, set: (s: number) => { m.vowel_length = s; } },
]));
/** Shared beats of a pair on one melody. A beat the engine wanted to whisper has a meaningless pitch, so it takes the other word's. */
function shareMelody(pairs: [Mora, Mora][], words: [Phrase[], Phrase[]]): void {
  const usable = pairs.flat().map((m) => m.pitch).filter((p) => p > 3).sort((p, q) => p - q), middle = usable[usable.length >> 1] ?? 0, fine = (m: Mora) => Math.abs(m.pitch - middle) < 0.45;
  const moved = new Map<Mora, number>();
  for (const [m, n] of pairs) {
    if (!m.pitch && !n.pitch) continue;
    const pitch = fine(m) === fine(n) ? (m.pitch + n.pitch) / 2 : fine(m) ? m.pitch : n.pitch;
    for (const k of [m, n]) { moved.set(k, fine(k) ? pitch - k.pitch : 0); k.pitch = pitch; }
  }
  // Beats only one word has move along with the beat before them.
  for (const word of words) {
    const moras = word.flatMap((p) => p.moras);
    moras.forEach((m, i) => { if (!moved.has(m) && m.pitch) m.pitch += moved.get(moras[i - 1]!) ?? moved.get(moras[i + 1]!) ?? 0; });
  }
}
/**
 * Gives both words of a pair the same timing except for the sound that differs, and the same melody when their accents match.
 * Changes `a` and `b` in place and returns the sounds that differ.
 */
export function alignPair(contrast: string, a: Phrase[], b: Phrase[], sameAccent: boolean): { a?: Slot; b?: Slot } {
  const x = slots(a), y = slots(b), best = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--)
    best[i]![j] = x[i]!.symbol === y[j]!.symbol ? 1 + best[i + 1]![j + 1]! : Math.max(best[i + 1]![j]!, best[i]![j + 1]!);
  const onlyA: Slot[] = [], onlyB: Slot[] = [], beats: [Mora, Mora][] = [];
  /** In a long-vowel pair, the short vowel that the long one is heard against. */ let short: Slot | undefined;
  let i = 0, j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i]!.symbol === y[j]!.symbol) { const s = (x[i]!.get() + y[j]!.get()) / 2; if (x[i]!.vowel) beats.push([x[i]!.vowel!, y[j]!.vowel!]); x[i++]!.set(s); y[j++]!.set(s); }
    else if (j >= y.length || (i < x.length && best[i + 1]![j]! >= best[i]![j + 1]!)) onlyA.push(x[i++]!);
    else { if (!onlyB.length) short = x[i - 1]; onlyB.push(y[j++]!); }
  }
  if (sameAccent) shareMelody(beats, [a, b]);
  const atLeast = (s: Slot | undefined, seconds: number) => s?.set(Math.max(s.get(), seconds));
  if (contrast === "long") atLeast(onlyB[0], PAIR_LENGTHS.long);
  if (contrast === "sokuon") atLeast(onlyB.find((s) => s.symbol === "cl"), PAIR_LENGTHS.sokuon);
  if (contrast === "nasal") atLeast(onlyB.find((s) => s.symbol === "N"), Math.max(PAIR_LENGTHS.nasal, onlyA[0] ? onlyA[0].get() + PAIR_LENGTHS.nasalOverOnset : 0));
  if (contrast === "ra-na") { onlyA[0]!.set(Math.min(onlyA[0]!.get(), PAIR_LENGTHS.tapMax)); atLeast(onlyB[0], PAIR_LENGTHS.murmurMin); }
  return { a: contrast === "long" ? short : onlyA[0], b: contrast === "sokuon" ? onlyB.find((s) => s.symbol === "cl") : contrast === "nasal" ? onlyB.find((s) => s.symbol === "N") : onlyB[0] };
}
export type LockItem = {
  key: string; file: string; ms: number; bytes: number; sha256: string; voice: string; reading: string; notation: string;
  /** Pairs: sound, beat, start and end in seconds. */ phones?: [string, number, number, number][];
  /** Where each question starts and ends in the finished clip, in seconds. */ asks?: [number, number][];
};
export type Lock = { engine: string; recipe: number; items: Record<string, LockItem> };
