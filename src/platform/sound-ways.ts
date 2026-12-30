import type { AudioManifest } from "../types.ts";
import { audio, wav } from "./audio.ts";

/*
 * Twelve sounds for the owner's ear, played in different ways. The numbers they call choppy show which part of playing breaks a sound on their iPhone.
 * On 30 December 2026 the same clips were smooth in a video and choppy in Mimi, and nobody else can hear that phone.
 *   now: the player of the app, with the phone's sound on already.  first: the same player, when the phone's sound was off.
 *   before: the player until build beefc2819782, which switched the phone's sound on for each word.  awake: that one, with the phone's sound on already.
 *   long: like before, at the phone's rate and with more silence around the word.  file: like before, the stored file as it is.
 *   broken: gaps cut in, to show that the listener hears them.
 * How to read the answer: only "before", "long" and "file" choppy: switching on was the cause.  "before" and "awake" but not "long": the rate or the short silence was.
 * A clip that is choppy in every way: the clip.  Each of the three words is played as "now" or "first" and as "before".
 */
export type Way = "now" | "first" | "before" | "awake" | "long" | "file" | "broken";
const KANJI = "pair/nasal-2/b/m1", RICE = "pair/ra-na-3/a/f1", FLOWER = "pair/ra-na-1/b/m2", SMALL = "word/w032/kw";
export const WAYS: readonly (readonly [Way, string])[] = [
  ["now", KANJI], ["before", RICE], ["awake", FLOWER], ["before", KANJI], ["long", RICE], ["broken", SMALL],
  ["now", FLOWER], ["file", KANJI], ["before", FLOWER], ["awake", RICE], ["long", FLOWER], ["first", RICE],
];
/** An iPhone keeps its sound on for about two seconds after the last one. Every number waits this long, so it starts from a known state, off or on. */
export const SETTLE_MS = 3000;
const OFF: readonly Way[] = ["first", "before", "long", "file"];

let el: HTMLAudioElement | null = null, items: AudioManifest["items"] | null = null, turn = 0, nothing = "", waiting: ReturnType<typeof setTimeout> | undefined;
let drop = () => {};
const made = new Map<number, string>();
/** Counts the visits to the sheet, so work of an earlier one leaves nothing behind. */
let visit = 0;
const LIMIT_MS = 15_000;
const inTime = <T>(p: Promise<T>) => { let t: ReturnType<typeof setTimeout>; return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error("too slow")), LIMIT_MS); })]).finally(() => clearTimeout(t)); };
/** Gets every sound ready before the first tap. Rejects when one takes too long, and resolves false when the sheet was left meanwhile. */
export async function prepareWays(): Promise<boolean> {
  const mine = ++visit, from = performance.now();
  const get = async (path: string) => { const r = await fetch(new URL(path, document.baseURI), { signal: AbortSignal.timeout(LIMIT_MS) }); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r; };
  const keep = (n: number, url: () => string) => { if (mine === visit && !made.has(n)) made.set(n, url()); };
  try {
    items ??= ((await inTime((await get("audio-manifest.json")).json())) as AudioManifest).items;
    for (const [n, [way, id]] of WAYS.entries()) {
      if (mine !== visit) return false;
      if (made.has(n)) continue;
      if (performance.now() - from > 3 * LIMIT_MS) throw new Error("too slow");
      if (way === "now" || way === "first") { if (!await inTime(audio.preload([id]))) throw new Error(`${id} is missing`); keep(n, () => ""); continue; }
      const bytes = await inTime((await get(items[id]!.file)).arrayBuffer());
      if (way === "file") { keep(n, () => URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }))); continue; }
      const old = way === "before" || way === "awake", rate = old ? 24_000 : 48_000, x = (await inTime(new OfflineAudioContext(1, 1, rate).decodeAudioData(bytes))).getChannelData(0);
      if (way === "broken") for (const at of [0.2, 0.35, 0.5]) x.fill(0, Math.round(at * rate), Math.round((at + 0.045) * rate));
      keep(n, () => (old ? wav(x, rate, 0.1, 0) : wav(x, rate)).url);
    }
  } catch (e) { if (mine !== visit) return false; throw e; }
  return mine === visit;
}
/** Call inside a tap. `whole`: the sound reached its end. `steady`: the silent player ran all the time, or was not wanted. */
export async function playWay(n: number): Promise<{ whole: boolean; steady: boolean }> {
  const [way, id] = WAYS[n]!, url = made.get(n), wantsBase = !OFF.includes(way);
  hushWays();
  const mine = turn;
  let steady = true, beat = -2;
  if (url === undefined) return { whole: false, steady };
  // This tap lets both players sound later, by themselves.
  void audio.unlock();
  if (!el) { el = new Audio(); el.src = nothing ||= wav(new Float32Array(0), 48_000, 0.1, 0).url; el.play().catch((e: unknown) => { if ((e as Error | null)?.name === "NotAllowedError") el = null; }); }
  if (!wantsBase) audio.rest();
  // The first second is for the phone to switch its sound on.
  let looks = 0;
  const watch = wantsBase ? setInterval(() => { const b = audio.beat(); if (++looks > 4 && (b < 0 || b === beat)) steady = false; beat = b; }, 250) : undefined;
  try {
    await new Promise<void>((go) => { waiting = setTimeout(go, SETTLE_MS); drop = go; });
    if (mine !== turn) return { whole: false, steady };
    if (way === "now" || way === "first") { const whole = (await audio.play(id)) === "ended" && mine === turn; return { whole, steady: steady && (!whole || audio.beat() >= 0) }; }
    const p = el;
    if (!p) return { whole: false, steady };
    const whole = await new Promise<boolean>((done) => {
      const over = (all: boolean) => { clearTimeout(limit); p.onended = p.onerror = null; if (!all) p.pause(); done(all && mine === turn); }, limit = setTimeout(over, 6000, false);
      drop = () => over(false);
      p.onended = () => over(true); p.onerror = () => over(false);
      p.src = url;
      // Started at once, without waiting until it is loaded, as before.
      p.play().catch((e: unknown) => { if ((e as Error | null)?.name === "NotAllowedError") el = null; over(false); });
    });
    return { whole, steady };
  } finally { clearInterval(watch); }
}
export function hushWays() {
  turn++;
  clearTimeout(waiting); drop(); drop = () => {};
  audio.stop();
  el?.pause();
}
/** Nothing stays behind that the lock screen could start. */
export function leaveWays() {
  visit++;
  hushWays();
  if (el) { el.removeAttribute("src"); el.load(); el = null; }
  for (const url of made.values()) if (url) URL.revokeObjectURL(url);
  made.clear();
}
