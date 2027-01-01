/** Signal measurements used by the voice build and the offline check. Mono Float32 at one sample rate. */
export const db = (x: number): number => (x > 0 ? 20 * Math.log10(x) : -Infinity);
export const round = (x: number, d = 2): number => (Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : x);
export const median = (xs: number[]): number => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
export const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
export const sd = (xs: number[]): number => { const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); };

type Biquad = [number, number, number, number, number];
function biquad(x: Float32Array, [b0, b1, b2, a1, a2]: Biquad): Float32Array {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i]!, o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o;
  }
  return y;
}
/** ITU-R BS.1770 K-weighting, derived for the given sample rate. */
function kWeight(x: Float32Array, rate: number): Float32Array {
  const shelf = ((): Biquad => {
    const G = 3.999843853973347, Q = 0.7071752369554196, K = Math.tan((Math.PI * 1681.974450955533) / rate);
    const Vh = 10 ** (G / 20), Vb = Vh ** 0.4996667741545416, a0 = 1 + K / Q + K * K;
    return [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  })();
  const high = ((): Biquad => {
    const Q = 0.5003270373238773, K = Math.tan((Math.PI * 38.13547087602444) / rate), a0 = 1 + K / Q + K * K;
    return [1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  })();
  return biquad(biquad(x, shelf), high);
}
const lufs = (ms: number): number => -0.691 + 10 * Math.log10(ms);
/**
 * Integrated loudness. Clips with at least 0.8 s of sound use the BS.1770 gate (400 ms blocks, 75% overlap).
 * Shorter ones have too few blocks, so they use the K-weighted level over the sounding part.
 */
export function loudness(x: Float32Array, rate: number): number {
  const { start, end } = bounds(x, rate), k = kWeight(x, rate);
  const power = (a: number, b: number) => { let s = 0; for (let i = a; i < b; i++) s += k[i]! * k[i]!; return s / Math.max(1, b - a); };
  if (end - start < 0.8 * rate) return lufs(power(start, end));
  const size = Math.round(0.4 * rate), hop = Math.round(0.1 * rate), blocks: number[] = [];
  for (let i = 0; i + size <= x.length; i += hop) blocks.push(power(i, i + size));
  const loud = blocks.filter((p) => lufs(p) > -70);
  if (!loud.length) return -Infinity;
  const gate = lufs(mean(loud)) - 10;
  return lufs(mean(loud.filter((p) => lufs(p) > gate)));
}

const TAPS = 24;
const SINC = [1, 2, 3].map((k) => {
  const h = new Float64Array(TAPS * 2);
  for (let i = 0; i < h.length; i++) {
    const t = i - TAPS + 1 - k / 4;
    h[i] = (Math.sin(Math.PI * t) / (Math.PI * t)) * (0.5 + 0.5 * Math.cos((Math.PI * t) / (TAPS + 1)));
  }
  return h;
});
/** Peak in dBFS after 4× oversampling. */
export function truePeak(x: Float32Array): number {
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const near = peak * 0.5;
  for (let n = 0; n < x.length; n++) {
    if (Math.abs(x[n]!) < near && Math.abs(x[n + 1] ?? 0) < near) continue;
    for (const h of SINC) {
      let s = 0;
      for (let i = 0; i < h.length; i++) s += h[i]! * (x[n + i - TAPS + 1] ?? 0);
      peak = Math.max(peak, Math.abs(s));
    }
  }
  return db(peak);
}
/** Runs of samples stuck at full scale. */
export function clippedRuns(x: Float32Array): number {
  let runs = 0, n = 0;
  for (const v of x) { if (Math.abs(v) >= 0.9995) { if (++n === 2) runs++; } else n = 0; }
  return runs;
}
/** RMS per hop in dBFS, window centred on the hop. */
export function envelope(x: Float32Array, rate: number, hopMs = 2.5, winMs = 10): number[] {
  const hop = (rate * hopMs) / 1000, half = (rate * winMs) / 2000, out: number[] = [];
  for (let c = 0; c < x.length; c += hop) {
    const a = Math.max(0, Math.round(c - half)), b = Math.min(x.length, Math.round(c + half));
    let s = 0;
    for (let i = a; i < b; i++) s += x[i]! * x[i]!;
    out.push(10 * Math.log10(s / Math.max(1, b - a) + 1e-12));
  }
  return out;
}
/** First and last sample of the sound: `below` dB under the loudest 10 ms. */
export function bounds(x: Float32Array, rate: number, below = 42): { start: number; end: number } {
  const env = envelope(x, rate, 2.5, 5), floor = Math.max(...env) - below, hop = rate * 0.0025;
  const first = env.findIndex((v) => v > floor), last = env.length - 1 - [...env].reverse().findIndex((v) => v > floor);
  return { start: Math.max(0, Math.round(first * hop - hop)), end: Math.min(x.length, Math.round(last * hop + hop)) };
}
export type Pitch = { t: number; hz: number }[];
/** Autocorrelation pitch track, 10 ms steps, voiced frames only. */
export function pitchTrack(x: Float32Array, rate: number, lo = 60, hi = 480): Pitch {
  const dec = Math.max(1, Math.floor(rate / 8000)), n = Math.floor(x.length / dec), y = new Float32Array(n), r = rate / dec;
  // Low harmonics only: they stay correlated even while the pitch glides.
  const soft = filter(x, rate, "low", 700);
  for (let i = 0; i < n; i++) y[i] = soft[i * dec]!;
  const win = Math.round(0.025 * r), hop = Math.round(0.01 * r), lagLo = Math.floor(r / hi), lagHi = Math.ceil(r / lo), out: Pitch = [];
  let top = 0;
  for (let at = 0; at + win < n; at += hop) { let e = 0; for (let i = at; i < at + win; i++) e += y[i]! * y[i]!; top = Math.max(top, e); }
  for (let at = 0; at + win + lagHi < n; at += hop) {
    let e0 = 0;
    for (let i = at; i < at + win; i++) e0 += y[i]! * y[i]!;
    if (e0 < top * 0.003) continue;
    const c: number[] = [];
    for (let lag = 0; lag <= lagHi + 1; lag++) {
      let s = 0, e = 0;
      for (let i = at; i < at + win; i++) { s += y[i]! * y[i + lag]!; e += y[i + lag]! * y[i + lag]!; }
      c.push(s / Math.sqrt(e0 * e + 1e-12));
    }
    let best = -1;
    const max = Math.max(...c.slice(lagLo, lagHi + 1));
    if (max < 0.7) continue;
    for (let lag = lagLo; lag <= lagHi; lag++) if (c[lag]! > max * 0.92 && c[lag]! >= c[lag - 1]! && c[lag]! >= c[lag + 1]!) { best = lag; break; }
    if (best < 0) continue;
    const a = c[best - 1]!, b = c[best]!, d = c[best + 1]!, shift = (a - d) / (2 * (a - 2 * b + d) || 1);
    out.push({ t: (at + win / 2) / r, hz: r / (best + shift) });
  }
  return out;
}
/** How much of the energy lies between two frequencies, in dB below the whole, over the parts that sound. Real windows go into one FFT, so it takes a millisecond. */
export function bandShare(x: Float32Array, rate: number, lo: number, hi: number, win = 1024): number {
  const re = new Float64Array(win), im = new Float64Array(win), power = new Float64Array(win / 2), frames: number[] = [];
  for (let at = 0; at + win <= x.length; at += win / 2) { let e = 0; for (let i = 0; i < win; i++) e += x[at + i]! ** 2; frames.push(e); }
  const top = Math.max(...frames) * 1e-4;
  frames.forEach((e, n) => {
    if (e < top || !e) return;
    for (let i = 0, j = 0; i < win; i++) {
      re[j] = x[n * (win / 2) + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / win)); im[j] = 0;
      let bit = win >> 1; while (j & bit) { j ^= bit; bit >>= 1; } j |= bit;
    }
    for (let len = 2; len <= win; len *= 2) for (let k = 0; k < len / 2; k++) {
      const c = Math.cos((2 * Math.PI * k) / len), d = -Math.sin((2 * Math.PI * k) / len);
      for (let a = k; a < win; a += len) {
        const b = a + len / 2, r = re[b]! * c - im[b]! * d, i = re[b]! * d + im[b]! * c;
        re[b] = re[a]! - r; im[b] = im[a]! - i; re[a]! += r; im[a]! += i;
      }
    }
    for (let i = 0; i < win / 2; i++) power[i]! += re[i]! ** 2 + im[i]! ** 2;
  });
  let all = 0, band = 0;
  power.forEach((v, i) => { const hz = (i * rate) / win; all += v; if (hz >= lo && hz < hi) band += v; });
  return 10 * Math.log10(band / all + 1e-12);
}
/** Look-ahead limiter: turns single loud pitch pulses down smoothly instead of clipping them. `soft` reacts slower, so the volume never moves within one pitch pulse. */
export function limit(x: Float32Array, rate: number, ceilingDb: number, soft = false): Float32Array {
  const ceiling = 10 ** (ceilingDb / 20), ahead = Math.round((soft ? 0.012 : 0.004) * rate), release = Math.exp(-1 / ((soft ? 0.15 : 0.03) * rate)), need = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) need[i] = Math.min(1, ceiling / Math.max(1e-9, Math.abs(x[i]!)));
  const held = new Float32Array(x.length);
  let g = 1;
  for (let i = 0; i < x.length; i++) {
    let low = 1;
    for (let j = i; j <= i + ahead && j < x.length; j++) low = Math.min(low, need[j]!);
    g = low < g ? low : 1 - (1 - g) * release;
    held[i] = Math.min(g, low);
  }
  // Every value averaged for sample i already looked far enough ahead to include i, so the mean never exceeds what i needs.
  const out = new Float32Array(x.length);
  let sum = ahead + 1;
  for (let i = 0; i < x.length; i++) {
    sum += held[i]! - (held[i - ahead - 1] ?? 1);
    out[i] = x[i]! * Math.min(sum / (ahead + 1), need[i]!);
  }
  return out;
}
/** Second-order Butterworth low-pass or high-pass. */
export function filter(x: Float32Array, rate: number, kind: "low" | "high", hz: number): Float32Array {
  const K = Math.tan((Math.PI * hz) / rate), a0 = 1 + Math.SQRT2 * K + K * K, a1 = (2 * (K * K - 1)) / a0, a2 = (1 - Math.SQRT2 * K + K * K) / a0;
  const g = kind === "low" ? (K * K) / a0 : 1 / a0;
  return biquad(x, [g, kind === "low" ? 2 * g : -2 * g, g, a1, a2]);
}
/** Energy slower than any voice, in dB below the whole. */
export function rumble(x: Float32Array, rate: number): number {
  const low = filter(filter(x, rate, "low", 40), rate, "low", 40), e = (y: Float32Array) => y.reduce((s, v) => s + v * v, 0);
  return 10 * Math.log10(e(low) / e(x) + 1e-12);
}
/**
 * Takes away what lies below any voice. Many recordings of people wander far off the centre line, slower than anyone can hear, and their makers cut them there,
 * so they start and stop with a click, and a small speaker spends its movement on it. Each cut edge is first led gently back to the centre: filtering a cut would
 * only turn the click into a thump. Forwards and backwards, so nothing in the voice moves.
 */
export function deepClean(x: Float32Array, rate: number, hz = 55): Float32Array {
  const top = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), sounds = (v: number) => Math.abs(v) > top * 0.004, pad = Math.round(0.4 * rate), into = Math.round(0.012 * rate), near = Math.round(0.004 * rate);
  const first = x.findIndex(sounds), last = x.length - 1 - [...x].reverse().findIndex(sounds);
  if (first < 0 || last - first < 4 * into) return x;
  const a = first + into, b = last - into, level = (at: number) => { let s = 0; for (let i = at - near; i <= at + near; i++) s += x[i]!; return s / (2 * near + 1); }, la = level(a), lb = level(b);
  // Real quiet around the word stays as it is, and so does a voice that starts at once. Only an edge that lies still, off centre, is a cut.
  // Every 2 ms of the piece that would go are looked at, so a short burst of a consonant stays. Hiss 40 dB below the peak is not one.
  const still = (from: number, to: number, l: number) => {
    if (Math.abs(l) <= top * 0.005) return false;
    for (let i = from, n = Math.round(0.002 * rate); i + n <= to; i += n >> 1) { let s = 0; for (let k = 0; k < n; k++) s += (x[i + k]! - l) ** 2; if (Math.sqrt(s / n) > Math.max(Math.abs(l) * 0.4, top * 0.01)) return false; }
    return true;
  }, step = Math.round(0.001 * rate);
  const cutA = still(first + step, a + near, la), cutB = still(b - near, last - step, lb), fall = (d: number) => (d < pad ? 0.5 + 0.5 * Math.cos((Math.PI * d) / pad) : 0);
  let y: Float32Array = new Float32Array(x.length + 2 * pad);
  for (let i = 0; i < y.length; i++) {
    const at = i - pad;
    y[i] = cutA && at < a ? la * fall(a - at) : cutB && at > b ? lb * fall(at - b) : x[at] ?? 0;
  }
  for (let pass = 0; pass < 2; pass++) y = filter(y, rate, "high", hz).reverse();
  const out = y.slice(pad, pad + x.length);
  if (last + 1 < out.length) out.fill(0, last + 1);
  // What is left of a cut can be a lone tick before or after the word. No sound of speech is that short, that faint and that far from the rest.
  const ms = (n: number) => Math.round((n / 1000) * rate), silent = (from: number, to: number) => { for (let i = Math.max(0, from); i < Math.min(out.length, to); i++) if (Math.abs(out[i]!) > top * 0.01) return false; return true; };
  for (let side = 0; side < 2; side++) {
    const tick = out.findIndex((v) => Math.abs(v) > top * 0.01);
    if (tick >= 0 && silent(tick + ms(12), tick + ms(72)) && out.subarray(tick, tick + ms(12)).every((v) => Math.abs(v) < top * 0.1)) out.fill(0, 0, tick + ms(12));
    out.reverse();
  }
  return out;
}

/**
 * A single pulse of a creaky voice that jumps up again in the last 30 ms, when the word has already faded. It sounds like a tick. Several such pulses in a row are a creaky vowel and belong to the word.
 * The sound is read in steps of 2 ms. Where the steps begin is chance, so every beginning is tried and more than half of them must find the pulse. Silence before the word then changes nothing.
 */
export function lastPulse(x: Float32Array, rate: number, jump = 4, least = 0.45): { at: number; gain: number; msToEnd: number } | null {
  const w = Math.round(rate * 0.002), top = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), far = Math.max(0, x.findLastIndex((v) => Math.abs(v) > top * 0.1) - w * 40), found: { at: number; gain: number; msToEnd: number }[] = [];
  for (let phase = 0; phase < w; phase++) {
    const from = far + phase, peaks = Array.from({ length: Math.max(0, Math.floor((x.length - from) / w)) }, (_, i) => x.subarray(from + i * w, from + (i + 1) * w).reduce((m, v) => Math.max(m, Math.abs(v)), 0));
    const find = (upTo: number, jump: number, least: number) => { const some = peaks.slice(0, upTo), end = some.findLastIndex((v) => v > top * 0.1); return [some.findIndex((v, i) => i > end - 15 && i > 0 && v > top * least && v > jump * some[i - 1]!), end] as const; };
    const [at, end] = find(peaks.length, jump, least);
    // Another pulse before or after it makes a creaky vowel.
    const more = at >= 0 && (find(at, 3, 0.3)[0] >= 0 || peaks.slice(0, end + 1).some((v, i) => i > at + 1 && v > top * 0.3 && v > 3 * peaks[i - 1]!));
    if (at >= 0 && !more) found.push({ at: from + at * w, gain: (1.5 * peaks[at - 1]!) / Math.max(...peaks.slice(at, end + 1)), msToEnd: (end - at) * 2 });
  }
  return found.length > w / 2 ? found.sort((p, q) => p.at - q.at)[found.length >> 1]! : null;
}
/**
 * `p`: a pulse that is already known, as one that only shows in the finished MP3.
 * Turns such a pulse and what follows down to where the word had faded to. Nothing before it changes. A little stricter than the check, because MP3 changes the peaks. */
export function softEnd(x: Float32Array, rate: number, p = lastPulse(x, rate, 3.5, 0.4)): Float32Array {
  if (!p) return x;
  const ramp = Math.round(rate * 0.002), from = p.at - ramp;
  return x.map((v, i) => (i < from ? v : v * (1 + (p.gain - 1) * Math.min(1, (i - from) / ramp))));
}

/** Lifts everything above `hz` by `gain` dB, evenly: a shelf (Audio EQ Cookbook, slope 1). */
export function shelf(x: Float32Array, rate: number, hz: number, gain: number): Float32Array {
  const A = 10 ** (gain / 40), w = (2 * Math.PI * hz) / rate, c = Math.cos(w), r = Math.SQRT2 * Math.sqrt(A) * Math.sin(w), a0 = A + 1 - (A - 1) * c + r;
  return biquad(x, [(A * (A + 1 + (A - 1) * c + r)) / a0, (-2 * A * (A - 1 + (A + 1) * c)) / a0, (A * (A + 1 + (A - 1) * c - r)) / a0, (2 * (A - 1 - (A + 1) * c)) / a0, (A + 1 - (A - 1) * c - r) / a0]);
}
/** The strongest 20 ms of hiss (above 4 kHz) against the loudest 20 ms of voice (below 2 kHz), in dB. The sharpest of 113 recordings of people has -5.7. */
export function hissLevel(x: Float32Array, rate: number): number {
  const top = (kind: "low" | "high", hz: number) => Math.max(...envelope(filter(filter(x, rate, kind, hz), rate, kind, hz), rate, 2.5, 20));
  return top("high", 4000) - top("low", 2000);
}
/** Makes the voiced sounds of a dull voice as bright as people are, with one or more shelves. A hiss (s, sh, ch) is left as it was, and turned down where it is sharper than `hiss` dB. */
export function brighten(x: Float32Array, rate: number, { shelves, hiss, lack }: Bright): Float32Array {
  const wet = shelves.reduce((y, [hz, gain]) => shelf(y, rate, hz, gain), lack ? fillIn(x, rate, lack) : x);
  // Energy above 4 kHz against the rest, over 10 ms. From -6 to 0 dB the hiss takes over.
  const n = Math.round(rate * 0.005), power = (y: Float32Array) => { const sum = new Float64Array(y.length + 1); y.forEach((v, i) => { sum[i + 1] = sum[i]! + v * v; }); return (i: number) => sum[Math.min(y.length, i + n)]! - sum[Math.max(0, i - n)]!; };
  const high = power(filter(filter(x, rate, "high", 4000), rate, "high", 4000)), low = power(filter(filter(x, rate, "low", 2000), rate, "low", 2000));
  const share = x.map((_, i) => Math.min(1, Math.max(0, (-10 / 6) * Math.log10((high(i) + 1e-12) / (low(i) + 1e-12))))), mix = (dry: Float32Array) => x.map((_, i) => dry[i]! + (wet[i]! - dry[i]!) * share[i]!);
  let y = mix(x);
  for (let pass = 0, down = 0; pass < 4; pass++) {
    const over = hissLevel(y, rate) - hiss;
    if (over <= 0.2) break;
    y = mix(shelf(x, rate, 3000, -(down += over)));
  }
  return y;
}
export type Bright = { shelves: readonly (readonly [hz: number, gain: number])[]; hiss: number; /** Lifts, moment by moment, what a voice lacks in each band of `BANDS`. */ lack?: Lack };
export const BANDS: readonly (readonly [number, number])[] = [[2000, 4000], [4000, 6000], [6000, 8000], [8000, 10000]];
/** `usual`: the energy of each band in dB of the whole that a clear voice has. `share`: how much of what is missing is given back, from 0 to 1. `most`: never more than this many dB. */
export type Lack = { usual: readonly number[]; share: number; most: number };
/**
 * Some made voices are clear in a few loud vowels and dull in the rest, so a shelf that suits the middle leaves most of the voice muffled. Here each 21 ms gets back a part of what it lacks in its own bands, and a moment that is clear already stays as it is.
 * Only the louder moments are lifted, the vowels: fully within 12 dB of the loudest, not at all below 26. So no noise comes up, and a quiet n or m keeps the dull sound by which it is known. A loud one is lifted with the vowels. The gains move slowly (about 30 ms), so they cannot be heard as a flutter.
 */
export function fillIn(x: Float32Array, rate: number, { usual, share, most }: Lack): Float32Array {
  const N = 512, hop = 128, hz = rate / N, half = N / 2, win = Float64Array.from({ length: N }, (_, i) => Math.sin((Math.PI * (i + 0.5)) / N)), frames = Math.ceil((x.length + N) / hop), spectra: [Float64Array, Float64Array][] = [];
  const gains: number[][] = [], whole: number[] = [];
  for (let f = 0; f < frames; f++) {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = (x[f * hop - N + hop + i] ?? 0) * win[i]!;
    fft(re, im); spectra.push([re, im]);
    const power = (lo: number, hi: number) => { let s = 1e-12; for (let k = Math.ceil(lo / hz); k < hi / hz; k++) s += re[k]! ** 2 + im[k]! ** 2; return s; }, all = power(80, rate / 2);
    whole.push(10 * Math.log10(all)); gains.push(BANDS.map(([lo, hi], b) => Math.min(most, Math.max(0, share * (usual[b]! - 10 * Math.log10(power(lo, hi) / all))))));
  }
  const top = Math.max(...whole), awake = whole.map((v) => Math.min(1, Math.max(0, (v - top + 26) / 14)));
  const calm = gains.map((_, f) => BANDS.map((_, b) => { let s = 0, n = 0; for (let d = -3; d <= 3; d++) if (gains[f + d]) { const w = 4 - Math.abs(d); s += w * gains[f + d]![b]! * awake[f + d]!; n += w; } return s / n; }));
  const middle = BANDS.map(([lo, hi]) => (lo + hi) / 2), out = new Float64Array(x.length + 2 * N);
  spectra.forEach(([re, im], f) => {
    const g = calm[f]!, at = (v: number) => { if (v <= 1500) return 0; if (v <= middle[0]!) return (g[0]! * (v - 1500)) / (middle[0]! - 1500); for (let b = 1; b < middle.length; b++) if (v <= middle[b]!) return g[b - 1]! + ((g[b]! - g[b - 1]!) * (v - middle[b - 1]!)) / (middle[b]! - middle[b - 1]!); return g.at(-1)!; };
    for (let k = 0; k <= half; k++) { const m = 10 ** (at(k * hz) / 20); re[k]! *= m; im[k]! *= m; if (k && k < half) { re[N - k]! *= m; im[N - k]! *= m; } }
    // The inverse transform is the same one with the imaginary part turned over.
    for (let k = 0; k < N; k++) im[k] = -im[k]!;
    fft(re, im);
    for (let i = 0; i < N; i++) out[f * hop + hop + i]! += (re[i]! / N) * win[i]! * (hop / half);
  });
  return Float32Array.from(x, (_, i) => out[i + N]!);
}
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!]; } }
  for (let len = 2; len <= n; len <<= 1) for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
    const a = (-2 * Math.PI * k) / len, c = Math.cos(a), s = Math.sin(a), p = i + k, q = p + len / 2, r = re[q]! * c - im[q]! * s, t = re[q]! * s + im[q]! * c;
    re[q] = re[p]! - r; im[q] = im[p]! - t; re[p]! += r; im[p]! += t;
  }
}
