/**
 * Measures whether the sound that separates the two words of a pair is really there, from the decoded MP3s.
 * It shows a difference exists in the signal. It cannot show that a person hears it.
 */
import type { Contrast } from "../../src/types.ts";
import { bounds, envelope, filter, median, pitchTrack, round } from "./dsp.ts";
import type { LockItem } from "./plan.ts";

export type Clip = { pcm: Float32Array; rate: number; phones: NonNullable<LockItem["phones"]> };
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
  const x = shape(a), y = shape(b), first = a.phones[0]!, end = bounds(a.pcm, a.rate, 22).end / a.rate;
  const matched = shiftMs(x, y, end - 0.16, end + 0.05, -50, 300) - shiftMs(x, y, first[2] - 0.04, first[2] + 0.06, -25, 25);
  return median([matched, voicedMs(b, 10) - voicedMs(a, 10), voicedMs(b, 18) - voicedMs(a, 18)]);
}
const vowels = "aiueoAIUEO";

/** Quietest stretch between the vowels around the consonant that っ lengthens. */
export function closureMs(c: Clip, mora: number): number {
  const before = c.phones.filter((p) => p[1] < mora && vowels.includes(p[0])).at(-1)!, after = c.phones.find((p) => p[1] >= mora && vowels.includes(p[0]))!;
  const env = envelope(c.pcm, c.rate, STEP, 5), top = Math.max(...env), from = Math.round((before[2] * 1000) / STEP), to = Math.round((after[3] * 1000) / STEP);
  let best = 0, n = 0;
  for (let i = from; i <= to; i++) { n = env[i]! < top - 22 ? n + 1 : 0; best = Math.max(best, n); }
  return best * STEP;
}
/** Time from the release (first noise above 1200 Hz) to the start of vibration. Negative when the throat already hums before the release. */
export function voicingLagMs(c: Clip): number {
  const upTo = Math.round((c.phones.find((p) => vowels.includes(p[0]))![3] * 1000) / STEP), band = (kind: "low" | "high", hz: number, win: number) => { const e = envelope(twice(c.pcm, c.rate, kind, hz), c.rate, STEP, win).slice(0, upTo), top = Math.max(...e); return e.map((v) => v - top); };
  const noise = band("high", 1200, 5), hum = band("low", 400, 8), voice = band("low", 700, 8), release = noise.findIndex((v) => v > -32);
  for (let i = 0, run = 0; i < release; i++) { run = hum[i]! > -24 ? run + 1 : 0; if (run === 4) return (i - 3 - release) * STEP; }
  // Breath after a voiceless release has some low energy, so vibration counts from near the vowel's full strength.
  return (voice.findIndex((v) => v > -9) - release) * STEP;
}
/**
 * How long the sound hums at the consonant: the low band stays strong while the shut mouth takes away the band where あ is loudest.
 * That band starts above the second harmonic, so it depends on how high the voice is.
 */
export function murmurMs(c: Clip, consonant: string): number {
  const deep = median(pitchTrack(c.pcm, c.rate).map((p) => p.hz)) < 135, above = twice(c.pcm, c.rate, "high", deep ? 400 : 900);
  const low = envelope(twice(c.pcm, c.rate, "low", 400), c.rate, STEP, 8), mid = envelope(deep ? twice(above, c.rate, "low", 1000) : above, c.rate, STEP, 8);
  const at = c.phones.findIndex((p) => p[0] === consonant), [, , from, to] = c.phones[at]!, vowelEnd = c.phones[at + 1]![3], i = (s: number) => Math.max(0, Math.round((s * 1000) / STEP));
  const lowTop = Math.max(...low.slice(i(from), i(vowelEnd))), midTop = Math.max(...mid.slice(i((from + to) / 2), i(vowelEnd)));
  let n = 0;
  for (let k = i(from - 0.02); k < i(to + 0.02); k++) if (low[k]! > lowTop - 6 && mid[k]! < midTop - 7) n++;
  return n * STEP;
}
export const moraOf = (c: Clip, phone: string) => c.phones.find((p) => p[0] === phone)?.[1] ?? -1;

export function measure(contrast: Contrast, a: Clip, b: Clip): Measured {
  const result = (what: string, x: number, y: number, needed: number): Measured =>
    ({ a: round(x, 1), b: round(y, 1), unit: "ms", what, difference: round(y - x, 1), needed, ok: y - x >= needed });
  if (contrast === "long") return result("the end of the word comes later by", 0, laterMs(a, b), 60);
  if (contrast === "nasal") return result("the end of the word comes later by", 0, laterMs(a, b), 40);
  if (contrast === "sokuon") {
    const mora = moraOf(b, "cl");
    return result("silent closure", closureMs(a, mora), closureMs(b, mora), 50);
  }
  if (contrast === "voicing") return result("voicing starts earlier by", -voicingLagMs(a), -voicingLagMs(b), 15);
  return result("murmur before the vowel", murmurMs(a, "r"), murmurMs(b, "n"), 15);
}

/** Median distance in semitones between the two melodies, both stretched to the same length. Small means the pitch pattern gives nothing away. */
export function melodyGap(a: Clip, b: Clip): number {
  const line = (c: Clip) => { const t = pitchTrack(c.pcm, c.rate); return Array.from({ length: 20 }, (_, i) => 12 * Math.log2(t[Math.round((i * (t.length - 1)) / 19)]?.hz ?? NaN)); };
  const x = line(a), y = line(b);
  return round(median(x.map((v, i) => Math.abs(v - y[i]!)).filter(Number.isFinite)), 1);
}
