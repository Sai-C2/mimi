/**
 * The voices of sentences, dialogues and the words that nobody has recorded, since 29 December 2026, and of the sound pairs since 30 December.
 * They were made with Irodori-TTS v5 Small, an open model, and belong to no real person. The owner picked `s1` from samples.
 * `speech/index.json` lists for each sound its text, its file and where its questions lie, in seconds of the file.
 * `s1` to `s3` speak in the course, `ta1` to `ta3` only in the two unseen dialogues, and `held` only in the sound-pair test.
 * In pair practice `f1`, `m1` and `m2` are the voices of `s1`, `s2` and `s3`, and `f2` is a second woman.
 */
import INDEX from "./speech/index.json" with { type: "json" };

export const SPEECH_MODEL = "Irodori-TTS v5 Small";
export const SPEECH_VOICES: Record<string, { female: boolean; use: "training" | "test dialogues only" | "pair practice" | "held-out test voice" }> = {
  s1: { female: true, use: "training" }, s2: { female: false, use: "training" }, s3: { female: false, use: "training" },
  f1: { female: true, use: "pair practice" }, f2: { female: true, use: "pair practice" }, m1: { female: false, use: "pair practice" }, m2: { female: false, use: "pair practice" },
  held: { female: true, use: "held-out test voice" },
  ta1: { female: true, use: "test dialogues only" }, ta2: { female: true, use: "test dialogues only" }, ta3: { female: false, use: "test dialogues only" },
};
export type Speech = { voice: string; text: string; speed: number; file: string; /** Start and end of each question. */ asks?: [number, number][] };
export const SPEECH: Record<string, Speech> = INDEX as unknown as Record<string, Speech>;
export const speechFile = (file: string): URL => new URL(`./speech/${file}`, import.meta.url);
