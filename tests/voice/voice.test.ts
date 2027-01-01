import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SPEECH_VOICES } from "../../content/source/speech.ts";
import { allAudioItems } from "../../tools/content/sentences.ts";
import { fillIn, bandShare, brighten, clippedRuns, deepClean, filter, hissLevel, rumble, lastPulse, limit, loudness, pitchTrack, shelf, softEnd, truePeak, median } from "../../tools/voice/dsp.ts";
import { spokenText } from "../../tools/voice/overrides.ts";
import { measure, murmurMs, paceGap, voicingLagMs } from "../../tools/voice/contrast.ts";
import { BRIGHT, makeJobs, pairNotation } from "../../tools/voice/plan.ts";
import { endRise } from "../../tools/voice/question.ts";
import { apart, plain, wrote } from "../../tools/voice/heard.ts";
import { click, climb, cutOff, examine, heardRule, judge, voiceRule, wrongSound, type Facts } from "../../tools/voice/verify.ts";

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
  it("reads the transcripts of a pair word itself, long vowels included", () => {
    const pair = { text: "ビール", other: { kana: "ビル", text: "ビル" } }, h = { sha256: "1", kana: "ビール", heard: "ビール。", said: "びーる", off: 0 }, rule = (o: object) => heardRule("ビール", "1", { ...h, ...o }, pair);
    expect(rule({})).toBeNull(); expect(rule({ said: "びーるー", off: 1 })).toBeNull();
    expect(rule({ said: "びーるー" })).toMatch(/0 letters off/);
    expect(rule({ heard: "ビル", said: "びる", off: 1 })).toMatch(/no recogniser/);
    expect(rule({ said: "びる", off: 1 })).toMatch(/other word/); expect(rule({ said: "びる", off: 1, note: "why" })).toBeNull();
  });
  it("keeps はら and わら apart, although は can be said わ", () => {
    for (const [kana, other] of [["はら", "わら"], ["わら", "はら"], ["はな", "わな"]] as const) { expect(wrote(other, { kana, text: kana })).toBe(false); expect(heardRule(kana, "1", { sha256: "1", kana, heard: other, said: other, off: 1 }, { text: kana, other: { kana: "ない", text: "ない" } })).toMatch(/no recogniser/); }
    expect(wrote("つずく", { kana: "つづく", text: "続く" })).toBe(true);
  });
  it("knows the words that sound the same, and that 5 is 五 and not 号", () => {
    expect(wrote("気候", { kana: "きこう", text: "寄港" })).toBe(true); expect(wrote("5。", { kana: "ご", text: "五" })).toBe(true); expect(wrote("5", { kana: "ごう", text: "号" })).toBe(false);
    expect([plain("コーコー"), plain("こうこう"), plain("せんせい"), plain("ここ")]).toEqual(["こーこー", "こーこー", "せんせー", "ここ"]);
    expect([apart("びーる", "びる"), apart("びーる", "びーる"), apart("", "ab")]).toEqual([1, 0, 2]);
  });
  it("asks for a finished sound of every pair word, in its own voice", () => {
    const item = allAudioItems().find((i) => i.id === "pair/long-3/b/held")!, sound = { voice: "held", text: item.text, speed: 1, file: "index.json" };
    expect(makeJobs([item], { [item.id]: sound })[0]!.notation).toBe("ビ'イル");
    expect(() => makeJobs([item], { [item.id]: { ...sound, voice: "f1" } })).toThrow(/irodori/);
    expect(() => makeJobs([item], {})).toThrow(/no sound/);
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
  it("gives the pairs five voices with samples of their own, and the test one that nobody else has", () => {
    const sample = (v: string) => readFileSync(new URL(`../../content/source/speech/voices/${v}.flac`, import.meta.url)).toString("base64"), pairs = ["f1", "f2", "m1", "m2", "held"].map(sample);
    expect(new Set(pairs).size).toBe(5);
    for (const v of Object.keys(SPEECH_VOICES)) if (v !== "held") expect(sample(v) === sample("held"), v).toBe(false);
  });
});

describe("a creaky voice's last pulse", () => {
  const faded = tone(0.3, 220).map((x, i) => x * Math.max(0.05, 1 - i / (0.3 * RATE))), pulse = tone(0.004, 500), word = join(quiet(0.05), faded, pulse, quiet(0.12));
  const creaky = join(quiet(0.05), faded, ...Array.from({ length: 6 }, () => join(tone(0.004, 500), quiet(0.008))), quiet(0.12));
  it("is found and turned down, and nothing before it changes", () => {
    expect(lastPulse(word, RATE)).not.toBeNull(); const soft = softEnd(word, RATE), start = Math.round(0.345 * RATE);
    expect(lastPulse(soft, RATE)).toBeNull(); expect(soft.length).toBe(word.length); expect(soft.slice(0, start)).toEqual(word.slice(0, start)); expect(click(word)).toMatch(/tick/);
  });
  it("is left alone when several pulses make a creaky vowel, which belongs to the word", () => {
    expect(lastPulse(creaky, RATE)).toBeNull(); expect(softEnd(creaky, RATE)).toBe(creaky);
  });
  it("is found wherever the sound begins", () => {
    for (let n = 0; n < 48; n += 5) { expect(lastPulse(join(new Float32Array(n), word), RATE)).not.toBeNull(); expect(lastPulse(join(new Float32Array(n), creaky), RATE)).toBeNull(); }
  });
  it("is not seen in a word that simply fades or stops", () => { for (const x of [join(quiet(0.05), faded, quiet(0.12)), join(quiet(0.05), tone(0.3, 220), quiet(0.12))]) { expect(lastPulse(x, RATE)).toBeNull(); expect(softEnd(x, RATE)).toBe(x); } });
});

describe("the difference between two words of a pair", () => {
  const word = (...parts: Float32Array[]) => ({ pcm: join(quiet(0.05), ...parts, quiet(0.12)), rate: RATE }), v = (seconds: number) => tone(seconds, 220);
  it("finds a longer word, a longer silence, and neither where there is none", () => {
    const short = word(v(0.2)), long = word(v(0.35));
    expect(measure("long", short, long)).toMatchObject({ ok: true }); expect(measure("long", short, short).ok).toBe(false); expect(measure("nasal", long, short).ok).toBe(false);
    const one = word(v(0.12), quiet(0.05), v(0.15)), two = word(v(0.12), quiet(0.15), v(0.15));
    expect(measure("sokuon", one, two).difference).toBeGreaterThan(80); expect(measure("sokuon", one, one).ok).toBe(false); expect(measure("sokuon", two, one).ok).toBe(false);
  });
  it("finds a word that is said slower than its partner, not only longer", () => {
    const short = word(v(0.15), quiet(0.06), v(0.15)), long = word(v(0.15), quiet(0.2), v(0.15)), slow = word(v(0.15), quiet(0.2), v(0.35));
    expect(paceGap(short, long, "かた", "かった")).toBeLessThan(1.2); expect(paceGap(short, slow, "かた", "かった")).toBeGreaterThan(1.9);
    // Where the lengthened sound is the end itself, the ends are not compared.
    expect(paceGap(short, slow, "くろ", "くろう")).toBeLessThan(1.5);
  });
  it("finds a throat that hums before the lips open", () => {
    const noise = Float32Array.from({ length: 0.03 * RATE }, (_, i) => 0.2 * Math.sin(i * i * 0.7131)), vowel = tone(0.25, 220).map((x, i) => x + 0.1 * Math.sin((2 * Math.PI * 2200 * i) / RATE));
    const ta = word(noise, vowel), da = word(tone(0.06, 200, 0.12), vowel);
    expect(measure("voicing", ta, da).ok).toBe(true); expect(measure("voicing", ta, ta).ok).toBe(false); expect(measure("voicing", da, ta).ok).toBe(false);
  });
});

describe("where the voice of a pair word begins", () => {
  const noise = Float32Array.from({ length: 0.03 * RATE }, (_, i) => 0.2 * Math.sin(i * i * 0.7131)), vowel = (amp: number) => tone(0.09, 220, amp).map((x, i) => x + amp * 0.3 * Math.sin((2 * Math.PI * 2200 * i) / RATE));
  it("is looked for in the first syllable, even when the second is much louder", () => {
    const at = (second: number) => voicingLagMs({ pcm: join(quiet(0.05), noise, vowel(0.12), quiet(0.05), vowel(second), quiet(0.12)), rate: RATE });
    expect(at(0.5)).toBeLessThan(60); expect(Math.abs(at(0.5) - at(0.12))).toBeLessThanOrEqual(5);
  });
  it("does not depend on how loud the end of the word is, for な and ら either", () => {
    const open = (seconds: number, amp: number) => tone(seconds, 220, amp).map((x, i) => x + amp * 0.5 * Math.sin((2 * Math.PI * 1320 * i) / RATE)), clip = (hum: number, end: number) => ({ pcm: join(quiet(0.05), tone(hum, 220, 0.25), open(0.3, 0.3), open(0.15, end), quiet(0.12)), rate: RATE });
    const gap = (end: number) => measure("ra-na", clip(0.03, end), clip(0.08, end), true).difference;
    expect(gap(0.3)).toBeGreaterThan(30); for (const end of [0.05, 0.15, 0.6]) expect(gap(end)).toBe(gap(0.3));
  });
  it("does not depend on what is said after the beginning, nor on its pitch", () => {
    const vowel = (hz: number, seconds: number) => tone(seconds, hz, 0.3).map((x, i) => x + 0.15 * Math.sin((2 * Math.PI * hz * 6 * i) / RATE)), clip = (hum: number, ...rest: Float32Array[]) => ({ pcm: join(quiet(0.05), tone(hum, 120, 0.25), vowel(120, 0.32 - hum), ...rest, quiet(0.12)), rate: RATE });
    const plain = murmurMs(clip(0.08, vowel(120, 0.2)), true); expect(plain).toBeGreaterThan(50);
    // The whole word would now count as a high voice, and its loudest moment is 10 dB up.
    for (const rest of [vowel(240, 0.8), vowel(240, 0.8).map((x) => x * 3.2), quiet(0.2)]) expect(murmurMs(clip(0.08, rest), true)).toBe(plain);
  });
  it("is an estimate of time only: a dragged ending passes as a long vowel, so the recognisers must write the word", () => {
    const word = (last: number) => ({ pcm: join(quiet(0.05), tone(0.12, 220), quiet(0.05), tone(last, 220), quiet(0.12)), rate: RATE });
    expect(measure("long", word(0.12), word(0.2)).ok).toBe(true);
    expect(heardRule("ビール", "1", { sha256: "1", kana: "ビール", heard: "ビル", said: "びるー", off: 2 }, { text: "ビール", other: { kana: "ビル", text: "ビル" } })).toMatch(/no recogniser/);
  });
});

describe("a dull voice made brighter", () => {
  const level = (x: Float32Array) => 10 * Math.log10(x.subarray(2400, x.length - 2400).reduce((s, v) => s + v * v, 0) / (x.length - 4800));
  it("gets more above the shelf and nothing below it", () => {
    for (const [hz, gain] of [[200, 0], [7000, 6]] as const) { const x = tone(0.5, hz); expect(level(shelf(x, RATE, 2000, 6)) - level(x)).toBeCloseTo(gain, 0); }
  });
  const how = { shelves: [[2000, 6]] as const, hiss: -7 }, vowel = tone(0.3, 300).map((v, i) => v + 0.03 * Math.sin((2 * Math.PI * 6000 * i) / RATE)), word = (hiss: number) => join(quiet(0.05), tone(0.15, 6000, hiss), vowel, quiet(0.1));
  it("keeps a hiss as it was and lifts the vowel beside it", () => {
    const x = word(0.08), y = brighten(x, RATE, how), part = (z: Float32Array, a: number, b: number) => z.slice(a * RATE, b * RATE), near = (z: Float32Array) => 10 * Math.log10(z.reduce((s, v) => s + v * v, 0));
    expect(near(part(y, 0.07, 0.18)) - near(part(x, 0.07, 0.18))).toBeCloseTo(0, 1);
    expect(bandShare(part(y, 0.25, 0.45), RATE, 5500, 6500) - bandShare(part(x, 0.25, 0.45), RATE, 5500, 6500)).toBeGreaterThan(5);
  });
  it("gives a dull vowel back what it lacks, and leaves a clear one, a quiet sound and the low part alone", () => {
    const vowel = (high: number, amp = 1) => tone(0.3, 300, 0.3 * amp).map((v, i) => v + amp * high * Math.sin((2 * Math.PI * 5000 * i) / RATE)), lack = { usual: [-21, -29, -32, -34], share: 0.7, most: 16 };
    const x = join(quiet(0.1), vowel(0.001), quiet(0.1), vowel(0.05), quiet(0.1), vowel(0.001, 0.03), quiet(0.1)), y = fillIn(x, RATE, lack), rise = (from: number, hz: number) => { const cut = (z: Float32Array) => z.slice((from + 0.1) * RATE, (from + 0.2) * RATE), band = (z: Float32Array) => 10 * Math.log10(filter(filter(cut(z), RATE, "high", hz), RATE, "high", hz).reduce((s, v) => s + v * v, 0)); return band(y) - band(x); };
    expect(y).toHaveLength(x.length);
    expect(rise(0.1, 4000)).toBeGreaterThan(9); expect(rise(0.1, 4000)).toBeLessThan(16.5); expect(rise(0.5, 4000)).toBeCloseTo(0, 0); expect(rise(0.9, 4000)).toBeCloseTo(0, 0); expect(rise(0.1, 20)).toBeCloseTo(0, 1);
  });
  it("turns down a hiss that is sharper than people's, and the check refuses one", () => {
    const x = word(0.4); expect(hissLevel(x, RATE)).toBeGreaterThan(0); expect(wrongSound(x, "しお", "しお")).toMatch(/hiss/);
    const y = brighten(x, RATE, how); expect(hissLevel(y, RATE)).toBeLessThan(-6); expect(hissLevel(y, RATE)).toBeGreaterThan(-9); expect(wrongSound(y, "しお", "しお")).toBeNull();
  });
  it("is refused as a word with a stop that sounds like っ", () => {
    const x = join(quiet(0.05), tone(0.2, 220), quiet(0.2), tone(0.1, 220), quiet(0.1)); expect(wrongSound(x, "ライト", "らいっと", "ライト")).toMatch(/っ/); expect(wrongSound(x, "ライト", "らいと", "ライット")).toMatch(/ッ/); expect(wrongSound(x, "かった", "かた", "かった")).toBeNull(); expect(wrongSound(x, "かった", "かった")).toBeNull(); expect(wrongSound(x, "ライト", "らいと")).toBeNull();
  });
  it("is never the test voice, and the same for both words of a pair", () => {
    expect(Object.keys(BRIGHT)).not.toContain("held");
    const jobs = makeJobs(allAudioItems()).filter((j) => j.item.id.startsWith("pair/"));
    for (const j of jobs) expect("bright" in j.source.as ? j.source.as.bright : undefined).toEqual(BRIGHT[j.item.voiceKey]);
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
  it("finds a sound that was cut off, a click beside a word and a word that climbs", () => {
    const whole = join(quiet(0.05), tone(0.3, 200), quiet(0.05));
    expect(cutOff(whole)).toBeNull();
    expect(cutOff(whole.slice(0, Math.round(0.2 * RATE)))).toMatch(/at the end/);
    expect(cutOff(whole.slice(Math.round(0.1 * RATE)))).toMatch(/at the start/);
    expect(click(whole)).toBeNull();
    expect(click(join(quiet(0.05), tone(0.012, 900), quiet(0.15), tone(0.3, 200), quiet(0.05)))).toMatch(/click/);
    // The two parts of a word with っ are longer.
    expect(click(join(quiet(0.05), tone(0.12, 200), quiet(0.2), tone(0.15, 200), quiet(0.05)))).toBeNull();
    expect(climb(tone(0.6, (t) => 200 + 200 * t))).toBeGreaterThan(3);
    expect(climb(tone(0.6, (t) => 260 - 100 * t))).toBeLessThan(0);
  });
  it("limits peaks without clipping and leaves quiet parts alone", () => {
    const x = join(tone(0.3, 200, 0.2), tone(0.05, 200, 0.95), tone(0.3, 200, 0.2)), y = limit(x, RATE, -6);
    expect(Math.max(...y.map(Math.abs))).toBeLessThanOrEqual(10 ** (-6 / 20) + 1e-6);
    expect(clippedRuns(y)).toBe(0);
    expect(y[1000]).toBeCloseTo(x[1000]!, 6);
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
  it("expects a hiss in katakana words too", () => {
    for (const kana of ["チーズ", "ちーず"]) expect(judge({ ...item, id: "pair/x/a/f1", voiceKey: "f1", text: kana, kana, accent: 1 }, { ...good, high: -47 }).join()).toMatch(/dull/);
    expect(judge({ ...item, id: "pair/x/a/f1", voiceKey: "f1", text: "ビル", kana: "ビル", accent: 1 }, { ...good, high: -47 })).toEqual([]);
  });
  it("refuses a stray sound after the end, but not a last word after a pause", () => {
    const slow = { ...item, text: "見ます。", kana: "うみを みます。", speed: 0.75 };
    expect(judge(slow, { ...good, high: -28, lastMs: 230 }).join()).toMatch(/stray sound/);
    expect(judge(slow, { ...good, high: -28, lastMs: 520 })).toEqual([]);
    expect(examine(join(tone(0.6, 200), quiet(0.5), tone(0.1, 200))).lastMs).toBeLessThan(160);
    expect(examine(join(tone(0.6, 200), quiet(0.1), tone(0.1, 200))).lastMs).toBeUndefined();
  });
  it("refuses a dull sentence or pair word, but not an old recording", () => {
    expect(judge({ ...item, text: "一緒に見る？", kana: "いっしょに みる？" }, { ...good, high: -47 }, [5])).toEqual(["dull: only -47 dB from 8 to 10 kHz"]);
    expect(judge({ ...item, voiceKey: "kw", kana: "いっしょに みる？" }, { ...good, high: -47 }, [5])).toEqual([]);
    expect(judge({ ...item, voiceKey: "held", text: "地図", kana: "ちず", accent: 1 }, { ...good, high: -47 })).toHaveLength(1);
    expect(judge(item, { ...good, high: -47 }, [5]), "a sentence without a hiss").toEqual([]);
  });
  it("measures the share of a band", () => {
    const tone = (hz: number, by: number) => Float32Array.from({ length: 24000 }, (_, i) => by * Math.sin((2 * Math.PI * hz * i) / 24000)), low = tone(500, 0.5), high = tone(9000, 0.005);
    expect(bandShare(low.map((v, i) => v + high[i]!), 24000, 8000, 10000)).toBeCloseTo(-40, 0);
  });
  it.each<[string, Partial<Facts>]>([
    ["late start", { leadMs: 300 }], ["long end", { tailMs: 900, ms: good.ms + 900 }], ["long hole", { insideMs: 900 }], ["clipping", { clipped: 1 }],
    ["hot peak", { peak: -0.2 }], ["too quiet", { lufs: -25 }],
  ])("%s", (_, bad) => expect(judge(item, { ...good, ...bad }, [5])).toHaveLength(1));
  it("a rushed pair word, sooner in the test voice", () => {
    const word = { id: "pair/long-3/b/f1", voiceKey: "f1", text: "ビール", kana: "ビール", speed: 1, accent: 1 }, ms = (n: number) => ({ ...good, ms: n + 170 });
    expect(judge(word, ms(340)).join()).toMatch(/rushed/); expect(judge(word, ms(370))).toEqual([]);
    expect(judge({ ...word, voiceKey: "held" }, ms(370)).join()).toMatch(/rushed/);
  });
  it("flat or unmeasured questions", () => {
    expect(judge(item, good, [0])).toHaveLength(1);
    expect(judge(item, good, [])).toHaveLength(1);
    expect(judge({ ...item, text: "どこですか。どこ？" }, good, [5, 0.3])).toHaveLength(1);
    expect(judge({ ...item, text: "見る。" }, good)).toEqual([]);
  });
});

describe.runIf(existsSync(new URL("../../public/audio-manifest.json", import.meta.url)))("shipped manifest", () => {
  it("has exactly the clips the course needs, in the right voices", () => {
    const m = JSON.parse(readFileSync(new URL("../../public/audio-manifest.json", import.meta.url), "utf8")), items = allAudioItems();
    expect(Object.keys(m.items).sort()).toEqual(items.map((i) => i.id).sort());
    for (const i of items) {
      const got = m.items[i.id];
      expect(got.voice).toBe(i.voiceKey);
      expect(got.file).toBe(`a/${got.sha256.slice(0, 16)}.mp3`);
    }
  });
});
