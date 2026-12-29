/**
 * The voices of sentences, dialogues and the words that nobody has recorded, since 29 December 2026.
 * They were made with Irodori-TTS v5 Small, an open model, and belong to no real person. The owner picked `s1` from samples.
 * `speech/index.json` lists for each sound its text, its file and where its questions lie, in seconds of the file.
 * The first three speak in the course. The rest speak only in the two unseen dialogues.
 */
import INDEX from "./speech/index.json" with { type: "json" };

export const SPEECH_MODEL = "Irodori-TTS v5 Small";
export const SPEECH_VOICES: Record<string, { female: boolean; use: "training" | "test dialogues only" }> = {
  s1: { female: true, use: "training" }, s2: { female: false, use: "training" }, s3: { female: false, use: "training" },
  ta1: { female: true, use: "test dialogues only" }, ta2: { female: true, use: "test dialogues only" }, ta3: { female: false, use: "test dialogues only" },
};
export type Speech = { voice: string; text: string; speed: number; file: string; /** Start and end of each question. */ asks?: [number, number][] };
export const SPEECH: Record<string, Speech> = INDEX as unknown as Record<string, Speech>;
export const speechFile = (file: string): URL => new URL(`./speech/${file}`, import.meta.url);
