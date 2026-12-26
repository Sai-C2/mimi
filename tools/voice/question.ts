/** Does a question end in a rise? Measured on the sound itself. */
import { envelope, median, pitchTrack } from "./dsp.ts";
import type { Phone, Phrase } from "./engine.ts";

/** Start and end of each question phrase in the raw synthesis, in seconds. A question runs back to the pause before it. */
export function questionSpans(phones: Phone[], phrases: Phrase[], asked: boolean[]): [number, number][] {
  const out: [number, number][] = [];
  let mora = 0, from = phones[0]!.start;
  phrases.forEach((p, i) => {
    mora += p.moras.length;
    const end = phones.filter((x) => x.mora === mora - 1).at(-1)!.end;
    if (asked[i]) out.push([from, end]);
    if (p.pause_mora) from = end + phones.find((x) => x.p === "pau" && x.start >= end - 1e-6)!.end - end;
  });
  return out;
}
/**
 * Semitones from the lowest pitch of the last 0.45 s up to the end of the voicing, between two times.
 * The low may lie in the beat before the last one: です low and か high is heard as a rise too.
 * Voicing that dies long before the sound does counts as no rise: the listener would hear a whisper, not a melody.
 */
export function endRise(pcm: Float32Array, rate: number, from = 0, to = pcm.length / rate): number {
  const x = pcm.subarray(Math.max(0, Math.round(from * rate)), Math.min(pcm.length, Math.round((to + 0.06) * rate))), track = pitchTrack(x, rate), runs: { t: number; hz: number }[][] = [];
  for (const p of track) {
    const run = runs.at(-1), last = run?.at(-1);
    if (run && last && p.t - last.t < 0.025 && Math.abs(12 * Math.log2(p.hz / last.hz)) < 1.8) run.push(p); else runs.push([p]);
  }
  const run = runs.filter((r) => r.length >= 4).at(-1);
  if (!run) return 0;
  const env = envelope(x, rate, 10, 20), top = Math.max(...env), soundEnd = (env.length - 1 - [...env].reverse().findIndex((v) => v > top - 22)) * 0.01;
  if (soundEnd - run.at(-1)!.t > 0.12) return 0;
  const close = run.at(-1)!.t, end = median(run.slice(-3).map((p) => p.hz)), low = Math.min(...runs.filter((r) => r.length >= 3).flat().filter((p) => p.t > close - 0.45 && p.t < close - 0.025).map((p) => p.hz));
  return 12 * Math.log2(end / low);
}
