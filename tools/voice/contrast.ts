/**
 * Measures whether the sound that separates the two words of a pair is really there, from the decoded MP3s.
 * These are estimates of time. They show that something in the signal is longer or earlier, not which sound it is: a dragged ending would pass as a long vowel.
 * That it is the right word is for the speech recognisers (heard.ts), which must write it with its long vowel or ん. Whether a person hears the difference, neither can show.
 */
import type { Contrast } from "../../src/types.ts";
import { bounds, envelope, filter, median, pitchTrack, round } from "./dsp.ts";

export type Clip = { pcm: Float32Array; rate: number };
export type Measured = { a: number; b: number; unit: "ms"; what: string; difference: number; needed: number; ok: boolean };
const STEP = 2.5;

const twice = (x: Float32Array, rate: number, kind: "low" | "high", hz: number) => filter(filter(x, rate, kind, hz), rate, kind, hz);
/** Loudness over time in four bands, floored so silence does not dominate. */
function shape(c: Clip): number[][] {
  const { pcm: x, rate } = c, bands = [twice(x, rate, "low", 400), twice(twice(x, rate, "high", 400), rate, "low", 1000), twice(twice(x, rate, "high", 1000), rate, "low", 2500), twice(x, rate, "high", 2500)];
  return bands.map((b) => { const e = envelope(b, rate, STEP, 10), floor = Math.max(...e) - 35; return e.map((v) => Math.max(v, floor)); });
}
/** Where the sound of `a` between two times is found again in `b`: the shift in ms with the smallest difference. */
function shiftMs(a: number[][], b: number[][], from: number, to: number, lo: number, hi: number): number {
  const i0 = Math.max(0, Math.round((from * 1000) / STEP)), i1 = Math.round((to * 1000) / STEP);
  let best = Infinity, at = 0;
  for (let d = lo / STEP; d <= hi / STEP; d++) {
    let sum = 0;
    a.forEach((band, k) => { const other = b[k]!, floor = Math.min(...other); for (let i = i0; i < i1; i++) sum += Math.abs((band[i] ?? Math.min(...band)) - (other[i + d] ?? floor)); });
    if (sum < best) { best = sum; at = d; }
  }
  return at * STEP;
}
/** From the first strong voicing to the last, `below` dB under the loudest moment, in ms. */
function voicedMs(c: Clip, below: number): number {
  const env = envelope(twice(c.pcm, c.rate, "low", 700), c.rate, STEP, 12), floor = Math.max(...env) - below;
  return (env.length - 1 - [...env].reverse().findIndex((v) => v > floor) - env.findIndex((v) => v > floor)) * STEP;
}
/**
 * How much later the shared end of the word comes in `b`. Voices fade out differently from clip to clip, so one measure alone is unreliable.
 * This takes the middle of three: matching the last 200 ms of `a` inside `b`, and the length of strong voicing at two levels.
 */
export function laterMs(a: Clip, b: Clip): number {
  const x = shape(a), y = shape(b), end = bounds(a.pcm, a.rate, 22).end / a.rate, first = bounds(a.pcm, a.rate, 22).start / a.rate, other = bounds(b.pcm, b.rate, 22).start / b.rate, moved = (other - first) * 1000;
  const matched = shiftMs(x, y, end - 0.16, end + 0.05, -50, 400) - moved;
  return median([matched, voicedMs(b, 10) - voicedMs(a, 10), voicedMs(b, 18) - voicedMs(a, 18)]);
}
/** Longest quiet stretch inside the word, which っ lengthens. A stop at the start of the word is outside. */
export function closureMs(c: Clip): number {
  const env = envelope(c.pcm, c.rate, STEP, 5), top = Math.max(...env), strong = env.map((v) => v > top - 14), from = strong.indexOf(true), to = strong.lastIndexOf(true);
  let best = 0, n = 0;
  for (let i = from; i <= to; i++) { n = env[i]! < top - 22 ? n + 1 : 0; best = Math.max(best, n); }
  return best * STEP;
}
/**
 * The clip up to a quarter of a second after its first sound. The sound itself is cut, so nothing later can count: not as the measure of what is loud, and not in the pitch.
 * The first sound is looked for in the first 360 ms, because a clip begins with at most 110 ms of silence (LIMIT.leadMs).
 */
function beginning(c: Clip): Clip {
  // Twice, because where the word starts early, a loud sound late in those 360 ms would still set the level of the first search.
  const quarter = Math.round(0.25 * c.rate), from = (upTo: number) => bounds(c.pcm.subarray(0, upTo), c.rate, 30).start;
  return { pcm: c.pcm.slice(0, from(from(Math.round(0.36 * c.rate)) + quarter) + quarter), rate: c.rate };
}
/**
 * Time from the release (first noise above 1200 Hz) to the start of vibration. Negative when the throat already hums before the release.
 * Only the first syllable counts: a stronger vowel after it, as in たく, must not decide when the first one begins.
 */
export function voicingLagMs(word: Clip): number {
  const c = beginning(word), band = (kind: "low" | "high", hz: number, win: number) => envelope(twice(c.pcm, c.rate, kind, hz), c.rate, STEP, win), under = (e: number[]) => { const top = Math.max(...e); return e.map((v) => v - top); };
  const all = band("low", 700, 8), first = firstSyllable(all), noise = under(band("high", 1200, 5)), hum = under(band("low", 400, 8).slice(0, first)), voice = under(all.slice(0, first)), release = noise.findIndex((v) => v > -32);
  for (let i = 0, run = 0; i < Math.min(release, first); i++) { run = hum[i]! > -24 ? run + 1 : 0; if (run === 4) return (i - 3 - release) * STEP; }
  // Breath after a voiceless release has some low energy, so vibration counts from near the vowel's full strength.
  return (voice.findIndex((v) => v > -9) - release) * STEP;
}
/** Where the first vowel is over: its low band has been strong for 20 ms and then falls 14 dB below its own peak. */
function firstSyllable(voice: number[]): number {
  const loud = Math.max(...voice) - 20;
  let top = -Infinity, strong = 0;
  for (let i = 0; i < voice.length; i++) {
    if (voice[i]! > loud) { strong++; top = Math.max(top, voice[i]!); }
    if (strong * STEP >= 20 && voice[i]! < top - 14) return i;
  }
  return voice.length;
}
/**
 * How long the sound hums with a shut mouth: the low band stays strong while the band where あ is loudest is weak. `first`: before the first vowel, as in ライト and ナイト. Otherwise all such moments before the last vowel, as in わら and わな.
 * That band starts above the second harmonic, so it depends on how high the voice is.
 */
export function murmurMs(word: Clip, first = false): number {
  const c = first ? beginning(word) : word, deep = median(pitchTrack(c.pcm, c.rate).map((p) => p.hz)) < 135, above = twice(c.pcm, c.rate, "high", deep ? 400 : 900);
  const low = envelope(twice(c.pcm, c.rate, "low", 400), c.rate, STEP, 8), mid = envelope(deep ? twice(above, c.rate, "low", 1000) : above, c.rate, STEP, 8);
  const lowTop = Math.max(...low), midTop = Math.max(...mid), open = mid.map((v) => v > midTop - 9), last = first ? open.findIndex((_, i) => open.slice(i, i + 20 / STEP).every(Boolean)) : mid.lastIndexOf(Math.max(...mid.slice(mid.findLastIndex((v) => v > midTop - 7) - 12)));
  let n = 0;
  for (let k = 0; k < last; k++) if (low[k]! > lowTop - 8 && !open[k]) n++;
  return n * STEP;
}

/** `first`: the two words differ in their first sound. Only な and ら need to know. */
export function measure(contrast: Contrast, a: Clip, b: Clip, first = false): Measured {
  const result = (what: string, x: number, y: number, needed: number): Measured =>
    ({ a: round(x, 1), b: round(y, 1), unit: "ms", what, difference: round(y - x, 1), needed, ok: y - x >= needed });
  if (contrast === "long") return result("the end of the word comes later by", 0, laterMs(a, b), 60);
  if (contrast === "nasal") return result("the end of the word comes later by", 0, laterMs(a, b), 40);
  if (contrast === "sokuon") {
    return result("silent closure", closureMs(a), closureMs(b), 50);
  }
  if (contrast === "voicing") return result("voicing starts earlier by", -voicingLagMs(a), -voicingLagMs(b), 15);
  return result("murmur before the vowel", murmurMs(a, first), murmurMs(b, first), 15);
}

/** The usual distance in semitones between the two melodies, both stretched to the same length: a median, so a difference in less than half of the word does not show. */
export function melodyGap(a: Clip, b: Clip): number {
  const line = (c: Clip) => { const t = pitchTrack(c.pcm, c.rate); return Array.from({ length: 20 }, (_, i) => 12 * Math.log2(t[Math.round((i * (t.length - 1)) / 19)]?.hz ?? NaN)); };
  const x = line(a), y = line(b);
  return round(median(x.map((v, i) => Math.abs(v - y[i]!)).filter(Number.isFinite)), 1);
}

/** From the last release of the word to its end, in ms: た in both かた and かった. NaN when no stop is heard inside the word. */
const endings = new WeakMap<Float32Array, number>();
export function endingMs(c: Clip): number {
  const known = endings.get(c.pcm); if (known !== undefined) return known;
  const ms = ending(c); endings.set(c.pcm, ms); return ms;
}
function ending(c: Clip): number {
  const e = envelope(c.pcm, c.rate, 1, 5), top = Math.max(...e), from = e.findIndex((v) => v > top - 30), to = e.findLastIndex((v) => v > top - 30);
  for (let i = to - 60; i > from + 60; i--) if (e[i]! < top - 16 && e[i + 8]! - e[i]! >= 9) return to - i - 4;
  return NaN;
}
/** Whether both words end alike from the same stop on, as た in かた and かった or こう in きこう and きんこう. Only then can the ends be compared. */
function sameEnd(a: string, b: string): boolean {
  const plain = (s: string) => [...s].map((c) => (c >= "ァ" && c <= "ヶ" ? String.fromCharCode(c.charCodeAt(0) - 96) : c)).join(""), end = (s: string) => /^.+?([かきくけこがぎぐげごたちつてとだぢづでどじず][^かきくけこがぎぐげごたちつてとだぢづでどじず]*)$/.exec(plain(s))?.[1];
  return end(a) !== undefined && end(a) === end(b);
}
/**
 * How much slower one word of a pair is said than the other, 1 for the same pace. Otherwise the pace gives the answer away.
 * The larger of two: the end both words share, and the length of one beat. A word of one beat (ご) stretches by itself, so there only the end can count. NaN when neither can be measured.
 */
export function paceGap(a: Clip, b: Clip, kanaA: string, kanaB: string): number {
  const apart = (x: number, y: number) => Math.max(x / y, y / x), beat = (k: string) => k.replace(/[ゃゅょャュョァィゥェォ]/g, "").length, per = (c: Clip, k: string) => { const { start, end } = bounds(c.pcm, c.rate, 30); return (end - start) / beat(k); };
  const ends = sameEnd(kanaA, kanaB) ? apart(endingMs(a), endingMs(b)) : NaN, few = Math.min(beat(kanaA), beat(kanaB)) < 2;
  const known = [ends, few ? NaN : apart(per(a, kanaA), per(b, kanaB))].filter(Number.isFinite);
  return known.length ? round(Math.max(...known)) : NaN;
}
/** How much higher the first word of a pair starts than the second, in semitones, over the first 80 ms of voice. */
export function startGap(a: Clip, b: Clip): number {
  const start = (c: Clip) => { const t = pitchTrack(c.pcm, c.rate), from = t[0]?.t ?? 0; return 12 * Math.log2(median(t.filter((p) => p.t <= from + 0.08).map((p) => p.hz))); };
  return round(start(a) - start(b), 1);
}
