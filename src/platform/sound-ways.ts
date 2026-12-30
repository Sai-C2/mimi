import type { AudioManifest } from "../types.ts";
import { audio, wav } from "./audio.ts";

/*
 * Twelve sounds for the owner's ear, played in different ways. The numbers they call choppy show which part of playing breaks a sound on their iPhone.
 * On 30 December 2026 the same clips were smooth in a video and choppy in Mimi, and nobody else can hear that phone.
 *   now: the player of the app.  before: the player until build beefc2819782.  awake: that one, with the phone's sound kept on.
 *   long: that one, at the phone's rate and with more silence around the word.  file: the stored file as it is.
 *   broken: gaps cut in, to show that the listener hears them.
 */
export type Way = "now" | "before" | "awake" | "long" | "file" | "broken";
const KANJI = "pair/nasal-2/b/m1", RICE = "pair/ra-na-3/a/f1", FLOWER = "pair/ra-na-1/b/m2", GRANDMA = "pair/long-1/b/f2", SMALL = "word/w032/kw";
export const WAYS: readonly (readonly [Way, string])[] = [
  ["now", KANJI], ["before", RICE], ["awake", FLOWER], ["before", KANJI], ["long", RICE], ["broken", SMALL],
  ["now", GRANDMA], ["file", KANJI], ["before", FLOWER], ["awake", RICE], ["long", FLOWER], ["now", RICE],
];

let el: HTMLAudioElement | null = null, items: AudioManifest["items"] | null = null, turn = 0;
const made = new Map<number, string>();
/** Gets every sound ready, so each one can start inside its tap. */
export async function prepareWays(): Promise<void> {
  const get = async (path: string) => { const r = await fetch(new URL(path, document.baseURI)); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r; };
  items ??= ((await (await get("audio-manifest.json")).json()) as AudioManifest).items;
  for (const [n, [way, id]] of WAYS.entries()) {
    if (made.has(n)) continue;
    const bytes = await (await get(items[id]!.file)).arrayBuffer();
    if (way === "file") { made.set(n, URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }))); continue; }
    if (way === "now") { audio.preload([id]); made.set(n, ""); continue; }
    const rate = way === "before" || way === "awake" ? 24_000 : 48_000, x = (await new OfflineAudioContext(1, 1, rate).decodeAudioData(bytes)).getChannelData(0);
    if (way === "broken") for (const at of [0.2, 0.35, 0.5]) x.fill(0, Math.round(at * rate), Math.round((at + 0.045) * rate));
    made.set(n, (rate === 24_000 ? wav(x, rate, 0.1, 0) : wav(x, rate)).url);
  }
}
/** Call inside a tap. Resolves true when the sound reached its end. */
export function playWay(n: number): Promise<boolean> {
  const [way, id] = WAYS[n]!, mine = ++turn, url = made.get(n);
  hushWays();
  turn = mine;
  if (url === undefined) return Promise.resolve(false);
  if (way === "now") { void audio.unlock(); return audio.play(id).then((r) => r === "ended"); }
  if (way === "awake" || way === "broken") { audio.stop(); void audio.unlock(); } else audio.rest();
  const p = (el ??= new Audio());
  return new Promise((done) => {
    const over = (whole: boolean) => { clearTimeout(limit); done(whole && mine === turn); }, limit = setTimeout(over, 6000, false);
    p.onended = () => over(true); p.onerror = () => over(false);
    p.src = url;
    // Started at once, as before: the first tap is what lets an iPhone play it at all.
    p.play().catch(() => over(false));
  });
}
export function hushWays() {
  turn++;
  audio.stop();
  if (el && !el.paused) el.pause();
}
export function leaveWays() {
  hushWays();
  for (const url of made.values()) if (url) URL.revokeObjectURL(url);
  made.clear(); el = null;
}
