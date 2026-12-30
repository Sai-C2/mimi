import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { VOICES } from "../../content/source/voices.ts";
import { SPEECH_VOICES } from "../../content/source/speech.ts";
import { readingsMatch } from "../../tools/content/reading.ts";
import { allAudioItems } from "../../tools/content/sentences.ts";
import { bandShare, bounds, clippedRuns, deepClean, filter, rumble, limit, loudness, pitchTrack, trim, truePeak, median } from "../../tools/voice/dsp.ts";
import { spokenText } from "../../tools/voice/overrides.ts";
import type { Phrase } from "../../tools/voice/engine.ts";
import { alignPair, makeJobs, pairNotation } from "../../tools/voice/plan.ts";
import { endRise } from "../../tools/voice/question.ts";
import { examine, heardRule, judge, voiceRule, type Facts } from "../../tools/voice/verify.ts";

const RATE = 24000;
const tone = (seconds: number, hz: number | ((t: number) => number), amp = 0.3) => {
  let phase = 0;
  return Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => { phase += (2 * Math.PI * (typeof hz === "number" ? hz : hz(i / RATE))) / RATE; return amp * Math.sin(phase); });
};
const join = (...parts: Float32Array[]) => { const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const quiet = (seconds: number) => new Float32Array(Math.round(seconds * RATE));

describe("recordings that wander off centre", () => {
  // As in the Kanji alive files: silence, a cut to an offset, a voice on top of a slow drift, an offset again, and a cut to silence.
  const voice = join(quiet(0.2), tone(0.4, 110, 0.4), quiet(0.2)), drift = Float32Array.from(voice, (_, i) => 0.12 * Math.sin((2 * Math.PI * 4 * i) / RATE + 1));
  const raw = join(quiet(0.1), Float32Array.from(voice, (v, i) => v + drift[i]!), quiet(0.1)), clean = deepClean(raw, RATE);
  const jump = (x: Float32Array) => { let most = 0; for (const at of [0.1, 0.9]) for (let i = Math.round((at - 0.02) * RATE); i < (at + 0.02) * RATE; i++) most = Math.max(most, Math.abs(x[i]! - x[i - 24]!)); return most; };
  it("loses the drift and both clicks", () => {
    expect(rumble(raw, RATE)).toBeGreaterThan(-15); expect(rumble(clean, RATE)).toBeLessThan(-30);
    expect(jump(raw)).toBeGreaterThan(0.08); expect(jump(clean)).toBeLessThan(0.004);
  });
  it("leaves the voice as it was", () => {
    let off = 0, all = 0;
    for (let i = Math.round(0.35 * RATE); i < 0.65 * RATE; i++) { const v = voice[i - Math.round(0.1 * RATE)]!; off += (clean[i]! - v) ** 2; all += v * v; }
    expect(off / all).toBeLessThan(0.01);
  });
  it("keeps the first and last moments of a voice that starts and stops at once", () => {
    const x = join(quiet(0.1), tone(0.4, 105, 0.4), quiet(0.1)), y = deepClean(x, RATE), power = (z: Float32Array, a: number, b: number) => z.subarray(a * RATE, b * RATE).reduce((s, v) => s + v * v, 0);
    expect(power(y, 0.1, 0.115) / power(x, 0.1, 0.115)).toBeGreaterThan(0.6);
    expect(power(y, 0.485, 0.5) / power(x, 0.485, 0.5)).toBeGreaterThan(0.6);
  });
  it("keeps a short burst of a consonant that is followed by quiet off centre", () => {
    const burst = Float32Array.from({ length: 0.004 * RATE }, (_, i) => 0.3 * Math.sin(2 * Math.PI * 3000 * i / RATE)), off = new Float32Array(0.03 * RATE).fill(0.05);
    const x = join(quiet(0.1), burst, off, tone(0.3, 200, 0.4), quiet(0.1)), y = deepClean(x, RATE), power = (z: Float32Array) => z.subarray(0.1 * RATE, 0.104 * RATE).reduce((s, v) => s + v * v, 0);
    expect(power(y) / power(x)).toBeGreaterThan(0.6);
    // The burst rides on the offset, at the start and at the end.
    const riding = join(quiet(0.1), burst.map((v) => 0.1 + v * 0.27), new Float32Array(0.03 * RATE).fill(0.1), tone(0.3, 200, 0.4), quiet(0.1));
    for (const flip of [false, true]) {
      const z = flip ? riding.slice().reverse() : riding, out = deepClean(z, RATE), high = filter(filter(flip ? out.slice().reverse() : out, RATE, "high", 1000), RATE, "high", 1000), was = filter(filter(riding, RATE, "high", 1000), RATE, "high", 1000);
      expect(power(high) / power(was)).toBeGreaterThan(0.5);
    }
  });
  it("takes a lone tick before or after the word away", () => {
    const x = join(quiet(0.05), tone(0.006, 400, 0.02), quiet(0.1), tone(0.4, 200, 0.4), quiet(0.1), tone(0.006, 400, 0.02), quiet(0.05)), y = deepClean(x, RATE);
    expect(y.subarray(0, 0.14 * RATE).every((s) => Math.abs(s) < 0.005)).toBe(true); expect(y.subarray(0.67 * RATE).every((s) => Math.abs(s) < 0.005)).toBe(true);
  });
  it("does not touch the quiet of a recording that is on centre", () => {
    const x = join(quiet(0.2), tone(0.4, 200, 0.3), quiet(0.2)), y = deepClean(x, RATE);
    expect(Math.max(...y.subarray(0, 0.15 * RATE).map(Math.abs))).toBeLessThan(0.003);
  });
});

describe("speech instructions", () => {
  it("writes pair words with the authored drop, long vowels as said and nothing devoiced", () => {
    expect(pairNotation("おばあさん", 2)).toBe("オバ'アサン");
    expect(pairNotation("ビール", 1)).toBe("ビ'イル");
    expect(pairNotation("こうこう", 0)).toBe("コオコオ'");
    expect(pairNotation("しゅっちょう", 0)).toBe("シュッチョオ'");
    expect(() => pairNotation("ご", 2)).toThrow();
  });
  it("knows which sentences ask something", () => {
    expect(spokenText("どこですか。はい。")).toBe("どこですか？はい。");
  });
  it("changes the key when the voice, accent or speed of a pair word changes", () => {
    const pair = (o: object = {}) => ["a", "b"].map((side) => ({ id: `pair/long-9/${side}/f1`, voiceKey: "f1", text: "", kana: side === "a" ? "ビル" : "ビール", speed: 1, accent: 1, ...o })), key = (o?: object) => makeJobs(pair(o))[0]!.key;
    expect(new Set([key(), key({ voiceKey: "f2" }), key({ speed: 0.75 }), key({ accent: 0 })]).size).toBe(4);
    expect(key()).toBe(key());
  });
  it("refuses a sentence whose sound says something else", () => {
    const item = { id: "line/d1/0", voiceKey: "s1", text: "はい。", kana: "はい。", speed: 1 }, sound = { voice: "s1", text: "はい。", speed: 1, file: "index.json" };
    expect(makeJobs([item], { [item.id]: sound })).toHaveLength(1);
    for (const o of [{ text: "いいえ。" }, { voice: "s2" }, { speed: 0.75 }]) expect(() => makeJobs([item], { [item.id]: { ...sound, ...o } })).toThrow(/irodori/);
    expect(() => makeJobs([item], {})).toThrow(/no sound/);
  });
  it("refuses a finished file that speech recognition did not hear, or heard as something else", () => {
    const h = { sha256: "1", kana: "はい。", heard: "はい", said: "はい", off: 0 };
    expect(heardRule("はい。", "1", h)).toBeNull();
    expect(heardRule("はい。", "1", undefined)).toMatch(/has not heard/);
    expect(heardRule("はい。", "2", h)).toMatch(/changed after/);
    expect(heardRule("いいえ。", "1", h)).toMatch(/was heard for/);
    expect(heardRule("はい。", "1", { ...h, off: 2 })).toMatch(/nobody has explained/);
  });
  it("gives both words of a pair the same timing apart from the trained sound", () => {
    const phrase = (sounds: [string | null, number, string, number][]): Phrase[] => [{ accent: 1, pause_mora: null, is_interrogative: false, moras: sounds.map(([c, cl, v, vl]) => ({ text: "", consonant: c, consonant_length: c ? cl : null, vowel: v, vowel_length: vl, pitch: 5 })) }];
    const total = (p: Phrase[]) => p[0]!.moras.reduce((t, m) => t + (m.consonant_length ?? 0) + m.vowel_length, 0);
    const toru = phrase([["t", 0.06, "o", 0.1], ["r", 0.04, "u", 0.2]]), tooru = phrase([["t", 0.05, "o", 0.06], [null, 0, "o", 0.05], ["r", 0.03, "u", 0.1]]);
    alignPair("long", toru, tooru, true);
    expect(total(tooru) - total(toru)).toBeCloseTo(0.1, 5);
    const kite = phrase([["k", 0.06, "i", 0.08], ["t", 0.05, "e", 0.15]]), kitte = phrase([["k", 0.06, "i", 0.06], [null, 0, "cl", 0.05], ["t", 0.05, "e", 0.1]]);
    alignPair("sokuon", kite, kitte, true);
    expect(total(kitte) - total(kite)).toBeCloseTo(0.12, 5);
    const wara = phrase([["w", 0.05, "a", 0.05], ["r", 0.07, "a", 0.1]]), wana = phrase([["w", 0.05, "a", 0.05], ["n", 0.05, "a", 0.1]]);
    alignPair("ra-na", wara, wana, true);
    const low = phrase([["k", 0.06, "a", 0.1], ["t", 0.05, "a", 0.1]]), high = phrase([["k", 0.06, "a", 0.1], [null, 0, "cl", 0.1], ["t", 0.05, "a", 0.1]]);
    high[0]!.moras[0]!.pitch = 5.3; high[0]!.moras[1]!.pitch = 0; low[0]!.moras[1]!.pitch = 4;
    alignPair("sokuon", low, high, true);
    expect(high[0]!.moras.map((m) => m.pitch)).toEqual([5.15, 0, 5]);
    expect(low[0]!.moras.map((m) => m.pitch)).toEqual([5.15, 5]);
    expect([wara[0]!.moras[1]!.consonant_length, wana[0]!.moras[1]!.consonant_length]).toEqual([0.045, 0.075]);
  });
});

describe("the test wall", () => {
  it("keeps the held-out and test voices away from practice in the real item list", () => {
    for (const i of allAudioItems()) expect(voiceRule(i.id, i.voiceKey)).toBeNull();
  });
  it("notices a leak", () => {
    expect(voiceRule("pair/long-1/a/f1", "held")).toMatch(/held-out/);
    expect(voiceRule("line/d1/0", "ta1")).toMatch(/wall/);
    expect(voiceRule("line/ta/0", "s1")).toMatch(/wall/);
    expect(voiceRule("line/d1/0", "s1")).toBeNull();
    expect(voiceRule("line/d1/0", "f1")).toMatch(/pairs/);
    expect(voiceRule("pair/long-1/a/s1", "s1")).toMatch(/pairs/);
    expect(voiceRule("line/d1/0", "kw")).toMatch(/recordings/);
    expect(voiceRule("word/w032/kw", "s1")).toMatch(/recordings/);
  });
  it("uses five different engine styles for the pairs", () => {
    expect(new Set(["f1", "f2", "m1", "m2", "held"].map((v) => VOICES[v]!.style)).size).toBe(5);
  });
});

describe("measurements", () => {
  it("measures loudness, peak and pitch of a known tone", () => {
    const x = tone(2, 997, 0.5);
    // A 997 Hz sine at −6.02 dBFS reads −9.03 LUFS in one channel (BS.1770).
    expect(loudness(x, RATE)).toBeCloseTo(-9.03, 1);
    expect(truePeak(x)).toBeCloseTo(-6.02, 1);
    expect(median(pitchTrack(tone(1, 180), RATE).map((p) => p.hz))).toBeCloseTo(180, 0);
  });
  it("finds a peak between two samples", () => {
    const x = Float32Array.from({ length: 2400 }, (_, i) => Math.sin((Math.PI / 2) * i + Math.PI / 4));
    expect(Math.max(...x)).toBeCloseTo(0.707, 2);
    expect(truePeak(x)).toBeGreaterThan(-0.3);
  });
  it("limits peaks without clipping and leaves quiet parts alone", () => {
    const x = join(tone(0.3, 200, 0.2), tone(0.05, 200, 0.95), tone(0.3, 200, 0.2)), y = limit(x, RATE, -6);
    expect(Math.max(...y.map(Math.abs))).toBeLessThanOrEqual(10 ** (-6 / 20) + 1e-6);
    expect(clippedRuns(y)).toBe(0);
    expect(y[1000]).toBeCloseTo(x[1000]!, 6);
  });
  it("trims to fixed margins", () => {
    const x = join(quiet(0.3), tone(0.2, 200), quiet(0.1), tone(0.2, 200), quiet(0.4)), { pcm, offset } = trim(x, RATE, 0.05, 0.12), b = bounds(pcm, RATE);
    expect(offset).toBeCloseTo(0.25, 1);
    expect(b.start / RATE).toBeCloseTo(0.05, 1);
    expect((pcm.length - b.end) / RATE).toBeCloseTo(0.12, 1);
  });
  it("tells a rising end from a falling one", () => {
    expect(endRise(tone(0.8, (t) => (t < 0.6 ? 200 : 200 + 400 * (t - 0.6))), RATE)).toBeGreaterThan(3);
    expect(endRise(tone(0.8, (t) => 240 - 80 * t), RATE)).toBeLessThan(0.5);
    // A rise that turns into a whisper before the sound ends does not count.
    const breath = Float32Array.from({ length: 7200 }, (_, i) => 0.12 * Math.sin(i * i * 0.7131));
    expect(endRise(join(tone(0.6, (t) => 200 + 100 * t), breath), RATE)).toBe(0);
  });
  it("sees samples stuck at full scale", () => {
    expect(clippedRuns(Float32Array.from([0, 1, 1, 1, 0, 1, 0]))).toBe(1);
  });
});

describe("the check fails on bad clips", () => {
  const item = { id: "line/d6/0", voiceKey: "s1", text: "見る？", kana: "みる？", speed: 1 };
  const good: Facts = { ms: 900, leadMs: 50, tailMs: 120, insideMs: 60, lufs: -18, peak: -3, clipped: 0, f0: 200, rumble: -60, high: -28 };
  it("passes a good one", () => expect(judge(item, good, [5])).toEqual([]));
  it("refuses a stray sound after the end, but not a last word after a pause", () => {
    const slow = { ...item, text: "見ます。", kana: "うみを みます。", speed: 0.75 };
    expect(judge(slow, { ...good, high: -28, lastMs: 230 }).join()).toMatch(/stray sound/);
    expect(judge(slow, { ...good, high: -28, lastMs: 520 })).toEqual([]);
    expect(examine(join(tone(0.6, 200), quiet(0.5), tone(0.1, 200))).lastMs).toBeLessThan(160);
    expect(examine(join(tone(0.6, 200), quiet(0.1), tone(0.1, 200))).lastMs).toBeUndefined();
  });
  it("refuses a dull sentence, but not a pair or an old recording", () => {
    expect(judge({ ...item, text: "一緒に見る？", kana: "いっしょに みる？" }, { ...good, high: -47 }, [5])).toEqual(["dull: only -47 dB from 8 to 10 kHz"]);
    expect(judge({ ...item, voiceKey: "f1", kana: "いっしょに みる？" }, { ...good, high: -47 }, [5])).toEqual([]);
    expect(judge(item, { ...good, high: -47 }, [5]), "a sentence without a hiss").toEqual([]);
  });
  it("measures the share of a band", () => {
    const tone = (hz: number, by: number) => Float32Array.from({ length: 24000 }, (_, i) => by * Math.sin((2 * Math.PI * hz * i) / 24000)), low = tone(500, 0.5), high = tone(9000, 0.005);
    expect(bandShare(low.map((v, i) => v + high[i]!), 24000, 8000, 10000)).toBeCloseTo(-40, 0);
  });
  it.each<[string, Partial<Facts>]>([
    ["late start", { leadMs: 300 }], ["long end", { tailMs: 900 }], ["long hole", { insideMs: 900 }], ["clipping", { clipped: 1 }],
    ["hot peak", { peak: -0.2 }], ["too quiet", { lufs: -25 }],
  ])("%s", (_, bad) => expect(judge(item, { ...good, ...bad }, [5])).toHaveLength(1));
  it("flat or unmeasured questions", () => {
    expect(judge(item, good, [0])).toHaveLength(1);
    expect(judge(item, good, [])).toHaveLength(1);
    expect(judge({ ...item, text: "どこですか。どこ？" }, good, [5, 0.3])).toHaveLength(1);
    expect(judge({ ...item, text: "見る。" }, good)).toEqual([]);
  });
});

describe.runIf(existsSync(new URL("../../public/audio-manifest.json", import.meta.url)))("shipped manifest", () => {
  it("has exactly the clips the course needs, with the stored readings and voices", () => {
    const m = JSON.parse(readFileSync(new URL("../../public/audio-manifest.json", import.meta.url), "utf8")), items = allAudioItems();
    expect(Object.keys(m.items).sort()).toEqual(items.map((i) => i.id).sort());
    for (const i of items) {
      const got = m.items[i.id];
      expect(got.voice).toBe(i.voiceKey);
      expect(i.voiceKey in SPEECH_VOICES || readingsMatch(i.kana, got.reading), `${i.id} ${got.reading}`).toBe(true);
      expect(got.file).toBe(`a/${got.sha256.slice(0, 16)}.mp3`);
    }
  });
});
