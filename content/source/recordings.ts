/**
 * Real people saying single words. They replaced the computer voices on 29 December 2026, after the owner kept hearing choppy words whatever voice was used.
 * `recordings/index.json` lists for each word who says it, the file here and its name in the collection. The first one is played in the word check.
 * Left out: clips whose melody is not the standard one or that a speech recogniser took for another word (出かける), clips with audible hiss, a clip that is cut off while the voice still sounds (奥さん), and every clip of the second WaniKani speaker, who has a Kansai accent.
 */
import INDEX from "./recordings/index.json" with { type: "json" };

export type Recording = { by: string; file: string; source: string };
export const SPEAKERS: Record<string, { name: string; female: boolean; from: "Kanji alive" | "Tofugu and WaniKani" }> = {
  kw: { name: "Kanji alive, woman", female: true, from: "Kanji alive" },
  km: { name: "Kanji alive, man", female: false, from: "Kanji alive" },
  tm: { name: "WaniKani, man with a Tokyo accent", female: false, from: "Tofugu and WaniKani" },
};
export const RECORDINGS: Record<string, Recording[]> = INDEX;
export const recordingFile = (file: string): URL => new URL(`./recordings/${file}`, import.meta.url);
