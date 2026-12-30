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

export function readWav(buf: Buffer): { rate: number; pcm: Float32Array } {
  let at = 12, rate = 0;
  while (at + 8 <= buf.length) {
    const id = buf.toString("latin1", at, at + 4), size = buf.readUInt32LE(at + 4);
    if (id === "fmt ") {
      if (buf.readUInt16LE(at + 10) !== 1 || buf.readUInt16LE(at + 22) !== 16) throw new Error("expected 16-bit mono WAV");
      rate = buf.readUInt32LE(at + 12);
    } else if (id === "data") {
      const n = Math.min(size, buf.length - at - 8) >> 1, pcm = new Float32Array(n);
      for (let i = 0; i < n; i++) pcm[i] = buf.readInt16LE(at + 8 + i * 2) / 32768;
      return { rate, pcm };
    }
    at += 8 + size + (size & 1);
  }
  throw new Error("no data chunk in WAV");
}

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
/** Energy in dB between two frequencies over a slice, from a plain DFT on a Hann window. */
export function bandLevel(x: Float32Array, rate: number, from: number, to: number, lo: number, hi: number): number {
  const a = Math.max(0, Math.round(from * rate)), b = Math.min(x.length, Math.round(to * rate)), n = b - a;
  if (n < 16) return -Infinity;
  const step = Math.max(rate / n, 40);
  let sum = 0;
  for (let f = lo + step / 2; f < hi; f += step) {
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) {
      const v = x[a + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))), w = (2 * Math.PI * f * i) / rate;
      re += v * Math.cos(w); im -= v * Math.sin(w);
    }
    sum += ((re * re + im * im) / (n * n)) * (step * n / rate);
  }
  return 10 * Math.log10(sum + 1e-14);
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
/**
 * Cuts to the sound with fixed margins and short fades, so clips start promptly and never click.
 * `from` and `to` are the engine's own start and end of speech in seconds. Hum before the first and clicks after the last are artefacts and are dropped.
 */
export function trim(x: Float32Array, rate: number, lead: number, tail: number, from = 0, to = x.length / rate): { pcm: Float32Array; offset: number } {
  const hop = 0.0025, env = envelope(x, rate, hop * 1000, 5), top = Math.max(...env), i0 = Math.max(0, Math.round((from - 0.02) / hop));
  const first = (below: number) => { for (let i = i0; i < env.length; i++) if (env[i]! > top - below) return i * hop; return 0; };
  let last = env.length - 1;
  while (last > 0 && env[last]! <= top - 45) last--;
  for (let i = Math.round((to + 0.02) / hop), quiet = 0; i <= last; i++) { quiet = env[i]! < top - 32 ? quiet + 1 : 0; if (quiet === 4) { last = i; break; } }
  const start = Math.max(first(48) - lead, first(36) - lead - 0.04), end = last * hop + tail;
  const a = Math.round(start * rate), b = Math.round(end * rate), out = new Float32Array(b - a), stop = Math.round((last * hop + 0.03) * rate);
  for (let i = 0; i < out.length; i++) out[i] = a + i < stop ? (x[a + i] ?? 0) : 0;
  const inN = Math.round(Math.min(lead, 0.01) * rate), outN = Math.round(0.03 * rate);
  for (let i = 0; i < inN; i++) out[i]! *= i / inN;
  for (let i = 0; i < outN; i++) { const k = stop - a - 1 - i; if (k >= 0 && k < out.length) out[k]! *= i / outN; }
  return { pcm: out, offset: a / rate };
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
