/**
 * `npm run voice:verify` checks every committed clip without a speech engine and writes evidence/audio/report.json.
 * Needs only ffmpeg for decoding. Exits 1 when anything fails.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { RECORDINGS, SPEAKERS } from "../../content/source/recordings.ts";
import { SPEECH_MODEL, SPEECH_VOICES } from "../../content/source/speech.ts";
import type { AudioManifest, Contrast } from "../../src/types.ts";
import { allAudioItems, PAIR_VOICES, type AudioItem } from "../content/sentences.ts";
import { pairRows } from "../content/source.ts";
import { decodeMp3, mp3Header, pool, readAudio } from "./codec.ts";
import { closureMs, measure, melodyGap, paceGap, startGap, type Clip } from "./contrast.ts";
import { bandShare, bounds, clippedRuns, envelope, hissLevel, lastPulse, loudness, mean, median, pitchTrack, rumble, round, sd, truePeak } from "./dsp.ts";
import { spokenText } from "./overrides.ts";
import { apart, plain, wrote, type Word } from "./heard.ts";
import { endRise } from "./question.ts";
import { makeJobs, PEOPLE, SPEAKING, TARGET_LUFS, type Lock } from "./plan.ts";

export const LIMIT = {
  leadMs: [20, 110], tailMs: [60, 260], /** Quiet inside a clip, at normal speed. */ insideMs: 720, peakDb: -1, loudness: 1.5, loudnessSpread: 0.6,
  /** Semitones a question must climb at its end. */ rise: 2, slow: [1.15, 1.55], totalBytes: 14e6,
  /** Least energy from 8 to 10 kHz in a made sentence, in dB of the whole. Voices the owner heard as "underwater" had -45 to -60, the ones they picked -20 to -33. Words without a hiss (s, sh, ch, ts, z) have little there from anyone, so they have a lower limit, only against sound that is missing altogether. */ clear: -43, clearQuiet: -65,
  /** How far under its loudest moment a made file must be in its first 14 and last 28 ms, in dB. Louder means the voice was cut off. */ ends: -35,
  /** Least length of a pair word in ms, by its beats: at most 9 beats a second in practice, about 7 in the test. People say single words in about 350, 490, 600 and 700 ms. The owner heard ビール in 400 ms as choppy. */ wordMs: { practice: [0, 180, 220, 350, 470, 580], test: [0, 190, 285, 420, 550, 580] },
  /** Sharpest hiss of a made sound against its voice, in dB: that of the sharpest of 113 recordings of people. */ hiss: -5.7,
  /** Longest silence inside a pair word without っ in which a recogniser heard a っ, in ms. */ stop: 130,
  /** How much slower one word of a pair may be said than the other. More, and the pace gives the answer away. */ pace: { practice: 1.75, test: 1.35 },
  /** Most energy below 40 Hz in a recording of a person, in dB of the whole. Uncleaned ones went up to -1. */ rumble: -25,
} as const;
const RATE = 24000;

export type Facts = { ms: number; leadMs: number; tailMs: number; insideMs: number; lufs: number; peak: number; clipped: number; f0: number; /** Energy from 8 to 10 kHz. */ high: number; /** Energy below 40 Hz. */ rumble: number; /** The last piece of sound after a pause of 0.25 s or more, in ms. */ lastMs?: number; /** The first piece of sound before such a pause. */ firstMs?: number };
export function examine(pcm: Float32Array): Facts {
  const { start } = bounds(pcm, RATE, 36), { end } = bounds(pcm, RATE), env = envelope(pcm.subarray(start, end), RATE, 5, 10), floor = Math.max(...env) - 45;
  let quiet = 0, n = 0, last: number | undefined, first: number | undefined;
  env.forEach((v, i) => { if (v >= floor && n >= 50) { last = i; first ??= i - n; } n = v < floor ? n + 1 : 0; quiet = Math.max(quiet, n); });
  return {
    ms: Math.round((pcm.length / RATE) * 1000), leadMs: Math.round((start / RATE) * 1000), tailMs: Math.round(((pcm.length - end) / RATE) * 1000), insideMs: quiet * 5,
    lufs: round(loudness(pcm, RATE)), peak: round(truePeak(pcm)), clipped: clippedRuns(pcm), f0: round(median(pitchTrack(pcm, RATE).map((p) => p.hz)), 1),
    high: round(bandShare(pcm, RATE, 8000, 10000), 1), rumble: round(rumble(pcm, RATE), 1), ...(last === undefined ? {} : { lastMs: (env.length - last) * 5, firstMs: first! * 5 }),
  };
}
/** A made voice sometimes adds a stray syllable before or after a pause. What stands before the first and after the last pause must be long enough for its word. */
export function stray(item: AudioItem, f: Facts): string | null {
  const words = item.kana.split(/[\s、。？！]+/).filter(Boolean), least = (w: string) => w.replace(/[^ぁ-ゖァ-ヺー]|[ぁぃぅぇぉゃゅょァィゥェォャュョ]/g, "").length * (item.speed < 1 ? 100 : 60);
  if (f.lastMs !== undefined && f.lastMs < least(words.at(-1)!)) return `a stray sound of ${f.lastMs} ms after the end`;
  return f.firstMs !== undefined && f.firstMs < least(words[0]!) ? `a stray sound of ${f.firstMs} ms at the start` : null;
}
/** Whether a made file begins or ends in the middle of its sound. The builder adds silence, so this is only visible in the source. */
export function cutOff(x: Float32Array, rate = RATE): string | null {
  const n = Math.round(rate * 0.02), level = (a: number, b: number) => { let sum = 0; for (let i = a; i < b; i++) sum += x[i]! ** 2; return 10 * Math.log10(sum / (b - a) + 1e-12); };
  let top = -Infinity;
  for (let i = 0; i + n <= x.length; i += n / 2) top = Math.max(top, level(i, i + n));
  const start = level(2, Math.round(rate * 0.014)) - top, end = level(x.length - Math.round(rate * 0.03), x.length - 2) - top;
  return end > LIMIT.ends ? `cut off at the end, ${round(end, 0)} dB` : start > LIMIT.ends ? `cut off at the start, ${round(start, 0)} dB` : null;
}
/** A lone last pulse of a creaky voice (dsp.ts), which the build turns down. */
function tick(pcm: Float32Array): string | null {
  const t = lastPulse(pcm, RATE);
  return t ? `a tick ${t.msToEnd} ms before the end` : null;
}
/** A click or hum of less than 45 ms that stands 100 ms or more before or after a single word, or a tick at its end. */
export function click(pcm: Float32Array): string | null {
  const env = envelope(pcm, RATE, 2.5, 5), floor = Math.max(...env) - 36, on = env.flatMap((v, i) => (v > floor ? [i] : [])), pieces: [number, number][] = [];
  for (const i of on) { const p = pieces.at(-1); if (p && i - p[1] < 40) p[1] = i; else pieces.push([i, i]); }
  const short = pieces.length > 1 && [pieces[0]!, pieces.at(-1)!].find(([a, b]) => (b - a + 1) * 2.5 < 45);
  return short ? `a click of ${(short[1] - short[0] + 1) * 2.5} ms beside the word` : tick(pcm);
}
export const beats = (kana: string): number => kana.replace(/[^ぁ-ゖァ-ヺー]|[ぁぃぅぇぉゃゅょァィゥェォャュョ]/g, "").length;
/** A made sound with a hiss sharper than any person's. */
function sharp(pcm: Float32Array): string | null {
  const hiss = hissLevel(pcm, RATE);
  return hiss > LIMIT.hiss ? `a hiss of ${round(hiss, 1)} dB against the voice, people have at most ${LIMIT.hiss}` : null;
}
/** A pair word that would hurt or mislead: a hiss sharper than any person's, or a stop so long that one of the recognisers (`written`) took it for っ. */
export function wrongSound(pcm: Float32Array, kana: string, ...written: string[]): string | null {
  const hiss = sharp(pcm), stop = closureMs({ pcm, rate: RATE });
  if (hiss) return hiss;
  const small = /[っッ]/, said = small.test(kana) ? undefined : written.find((w) => small.test(w));
  return said && stop > LIMIT.stop ? `a stop of ${stop} ms was heard as っ: ${said}` : null;
}
/** How many semitones a word ends higher than it begins. A word whose pitch falls should not climb. */
export function climb(pcm: Float32Array): number {
  const t = pitchTrack(pcm, RATE).map((p) => p.hz), n = Math.max(1, Math.round(t.length / 4));
  return t.length < 4 ? 0 : round(12 * Math.log2(median(t.slice(-n)) / median(t.slice(0, n))), 1);
}
/** How many questions a line holds. */
export const questionCount = (item: AudioItem): number => (item.accent === undefined ? (spokenText(item.text).match(/？/g)?.length ?? 0) : 0);

/** Everything about one clip that can be judged from its numbers. */
export function judge(item: AudioItem, f: Facts, rises: number[] = []): string[] {
  const bad: string[] = [];
  if (f.leadMs < LIMIT.leadMs[0] || f.leadMs > LIMIT.leadMs[1]) bad.push(`starts after ${f.leadMs} ms`);
  if (f.tailMs < LIMIT.tailMs[0] || f.tailMs > LIMIT.tailMs[1] + (item.recording ? 30 : 0)) bad.push(`${f.tailMs} ms of silence at the end`);
  if (f.insideMs * item.speed > LIMIT.insideMs) bad.push(`${f.insideMs} ms of silence inside`);
  if (f.clipped) bad.push(`${f.clipped} clipped runs`);
  if (f.peak > LIMIT.peakDb) bad.push(`true peak ${f.peak} dBFS`);
  if (Math.abs(f.lufs - TARGET_LUFS) > LIMIT.loudness) bad.push(`loudness ${f.lufs} LUFS`);
  if (item.voiceKey in SPEECH_VOICES && f.high < (/[さしすせそちつざじずぜぞサシスセソチツザジズゼゾ]/.test(item.kana) ? LIMIT.clear : LIMIT.clearQuiet)) bad.push(`dull: only ${f.high} dB from 8 to 10 kHz`);
  if (item.recording && f.rumble > LIMIT.rumble) bad.push(`rumble only ${-f.rumble} dB below the voice`);
  // The silence of っ inside a single word is no pause between two sounds. `click` looks at those words.
  const extra = item.voiceKey in SPEECH_VOICES && !(item.accent !== undefined && /[っッ]/.test(item.kana)) ? stray(item, f) : null;
  if (extra) bad.push(extra);
  const word = f.ms - f.leadMs - f.tailMs, least = item.accent === undefined ? 0 : LIMIT.wordMs[item.voiceKey === "held" ? "test" : "practice"][beats(item.kana)] ?? 580;
  if (word < least) bad.push(`rushed: ${word} ms for ${beats(item.kana)} beats, needs ${least}`);
  if (rises.length !== questionCount(item)) bad.push(`${rises.length} questions measured, the text has ${questionCount(item)}`);
  for (const r of rises) if (r < LIMIT.rise) bad.push(`question rises only ${r} semitones`);
  return bad;
}
/** What speech recognition heard in a finished sentence or word (tools/voice/listen.py). `off` counts the letters by which the hiragana recogniser differs from the course's kana. Only in pair words do long vowels count. */
export type Heard = { sha256: string; kana: string; heard: string; said: string; off: number; /** Why a difference is the recogniser's and not the voice's. */ note?: string };
/** A finished file has no engine that reports its reading, so it must have been heard, exactly this file and for exactly this kana. */
export function heardRule(kana: string, sha256: string, h: Heard | undefined, pair?: { text: string; other: Word }): string | null {
  if (!h || typeof h.off !== "number" || ![h.heard, h.said].some((x) => typeof x === "string" && x.trim())) return "speech recognition has not heard it";
  if (h.sha256 !== sha256) return "the file changed after speech recognition heard it";
  if (h.kana !== kana) return `was heard for ${h.kana}, the course says ${kana}`;
  if (pair) {
    // Read from the transcripts themselves, long vowels included, and not from what listen.py concluded.
    const all = [h.heard, h.said];
    if (h.off !== apart(plain(kana), plain(h.said))) return `is said to be ${h.off} letters off, but ${h.said} is not`;
    if (!all.some((x) => wrote(x, { kana, text: pair.text }))) return `no recogniser wrote exactly ${kana}: ${all.join(", ")}`;
    if (!h.note && all.some((x) => wrote(x, pair.other))) return `a recogniser wrote the other word of the pair, and nobody has explained it: ${all.join(", ")}`;
  }
  if (h.off > 1 && !h.note) return `recognisers heard ${h.said}, ${h.off} beats off, and nobody has explained it`;
  return null;
}
/** Voices kept for tests must never reach practice audio. */
export function voiceRule(id: string, voice: string): string | null {
  if (/^pair practice|^held-out/.test(SPEECH_VOICES[voice]?.use ?? "") !== id.startsWith("pair/")) return `voice ${voice}: the pairs have their own voices, and only the pairs`;
  if (voice === "held" && !/^pair\/.+\/held$/.test(id)) return "the held-out voice is used outside its pair test";
  if (/^ta[123]$/.test(voice) !== /^(line|slow|gap|gram)\/t[ab]\//.test(id)) return `voice ${voice} is on the wrong side of the test wall`;
  if (voice in SPEAKERS !== (RECORDINGS[id.split("/")[1]!]?.some((r) => id === `word/${id.split("/")[1]}/${r.by}`) ?? false)) return `voice ${voice}: recordings of people belong to their own words only`;
  return null;
}

async function main() {
  const at = (p: string) => new URL(`../../${p}`, import.meta.url), json = (p: string) => JSON.parse(readFileSync(at(p), "utf8"));
  const failures: { id: string; problem: string }[] = [], fail = (id: string, problem: string) => void failures.push({ id, problem });
  const manifest: AudioManifest = json("public/audio-manifest.json"), lock: Lock = json("tools/voice/lock.json"), items = allAudioItems(), want = new Map(items.map((i) => [i.id, i]));

  if (manifest.engine !== SPEECH_MODEL) fail("manifest", `made with ${manifest.engine}, expected ${SPEECH_MODEL}`);
  for (const i of items) if (!manifest.items[i.id]) fail(i.id, "missing from the manifest");
  for (const id of Object.keys(manifest.items)) if (!want.has(id)) fail(id, "in the manifest but not in the course");
  const onDisk = new Set(readdirSync(at("public/a/"))), listed = new Set(Object.values(manifest.items).map((i) => i.file.slice(2)));
  for (const f of onDisk) if (!listed.has(f)) fail(f, "file is not in the manifest");
  const speech: Record<string, { file: string }> = json("content/source/speech/index.json"), heard: Record<string, Heard> = existsSync(at("evidence/audio/speech-heard.json")) ? json("evidence/audio/speech-heard.json") : {};
  let courseIds: number | null = null;
  if (existsSync(at("public/course.json"))) {
    const refs = new Set<string>();
    const walk = (v: unknown): void => {
      if (typeof v === "string") { if (/^(word|example|say|line|slow|gap|gram|pair|check)\/[\w/-]+$/.test(v)) refs.add(v); }
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(json("public/course.json"));
    courseIds = refs.size;
    for (const r of refs) if (!manifest.items[r]) fail(r, "used by course.json but has no audio");
  }

  const words = new Map(pairRows().map((p) => [p.id, p])), otherWord = (id: string): Word => { const [, p, side] = id.split("/"), w = words.get(p!)![side === "a" ? "b" : "a"]; return { kana: w.kana, text: w.written || w.kana }; };
  const facts = new Map<string, Facts>(), clips = new Map<string, Clip>(), files = new Map<string, { facts: Facts; pcm: Float32Array }>();
  const rises = new Map<string, number[]>(), keys = new Map(makeJobs(items).map((j) => [j.item.id, j.key]));
  await pool(items.filter((i) => manifest.items[i.id]), 3, async (item) => {
    const m = manifest.items[item.id]!, l = lock.items[item.id], path = at(`public/${m.file}`);
    if (!existsSync(path)) return fail(item.id, `${m.file} does not exist`);
    if (!files.has(m.file)) {
      const kbps = item.recording ? PEOPLE.kbps : SPEAKING.kbps, mp3 = readFileSync(path), sha = createHash("sha256").update(mp3).digest("hex"), head = mp3Header(mp3);
      if (sha !== m.sha256 || m.file !== `a/${sha.slice(0, 16)}.mp3`) fail(item.id, "file does not match its hash");
      if (mp3.length !== m.bytes) fail(item.id, "wrong size in the manifest");
      if (head?.rate !== RATE || head.channels !== 1 || head.kbps !== kbps) fail(item.id, `not a ${kbps} kbps mono 24 kHz MP3`);
      const pcm = await decodeMp3(mp3);
      files.set(m.file, { facts: examine(pcm), pcm });
    }
    const f = files.get(m.file)!;
    facts.set(item.id, f.facts);
    if (Math.abs(f.facts.ms - m.ms) > 2) fail(item.id, `decodes to ${f.facts.ms} ms, manifest says ${m.ms}`);
    const rise = (l?.asks ?? []).map(([from, to]) => round(endRise(f.pcm, RATE, from, to), 1));
    if (rise.length) rises.set(item.id, rise);
    for (const p of judge(item, f.facts, rise)) fail(item.id, p);
    if (m.voice !== item.voiceKey) fail(item.id, `voice ${m.voice}, expected ${item.voiceKey}`);
    const rule = voiceRule(item.id, m.voice);
    if (rule) fail(item.id, rule);
    // Speech recognisers heard each made file. Recordings are listed in evidence/audio/recordings-heard.json.
    // The finished MP3 of a pair word was heard, for the other files the source.
    const file = item.voiceKey in SPEECH_VOICES ? speech[item.id]?.file : undefined, pair = item.accent !== undefined;
    if (file) {
      const no = heardRule(item.kana, pair ? m.sha256 : createHash("sha256").update(readFileSync(at(`content/source/speech/${file}`))).digest("hex"), heard[file], pair ? { text: item.text, other: otherWord(item.id) } : undefined), cut = cutOff(await readAudio(fileURLToPath(at(`content/source/speech/${file}`)))), clicks = pair ? click(f.pcm) : l?.asks ? null : tick(f.pcm);
      for (const p of [no, cut, clicks, pair ? wrongSound(f.pcm, item.kana, heard[file]?.said ?? "", heard[file]?.heard ?? "") : sharp(f.pcm)]) if (p) fail(item.id, p);
    }
    if (!l || l.sha256 !== m.sha256 || l.reading !== m.reading || l.key !== keys.get(item.id)) fail(item.id, "out of date with its source. Run npm run voice");
    if (item.accent !== undefined) clips.set(item.id.slice(5), { pcm: f.pcm, rate: RATE });
  });

  const slowRatios: number[] = [];
  for (const i of items) if (i.id.startsWith("slow/")) {
    const fast = facts.get(i.id.replace("slow", "line")), slow = facts.get(i.id);
    if (!fast || !slow) continue;
    const ratio = (slow.ms - slow.leadMs - slow.tailMs) / (fast.ms - fast.leadMs - fast.tailMs);
    slowRatios.push(ratio);
    if (ratio < LIMIT.slow[0] || ratio > LIMIT.slow[1]) fail(i.id, `${round(ratio)} times the normal length`);
  }

  const pairs = pairRows().map((p) => ({
    id: p.id, contrast: p.contrast, words: `${p.a.kana} / ${p.b.kana}`, sameAccent: p.a.accent === p.b.accent,
    voices: Object.fromEntries(PAIR_VOICES.flatMap((v) => {
      const a = clips.get(`${p.id}/a/${v}`), b = clips.get(`${p.id}/b/${v}`);
      if (!a || !b) return [];
      const m = measure(p.contrast, a, b, p.a.kana[0] !== p.b.kana[0]);
      if (!m.ok) fail(`pair/${p.id}/*/${v}`, `weak contrast: ${m.what} ${m.a} and ${m.b} ms, needs ${m.needed} ms apart`);
      const pace = paceGap(a, b, p.a.kana, p.b.kana), most = LIMIT.pace[v === "held" ? "test" : "practice"];
      if (pace > most) fail(`pair/${p.id}/*/${v}`, `one word is said ${pace} times slower than the other, at most ${most}`);
      return [[v, { ...m, pace, ...(p.contrast === "voicing" && { startsHigherSemitones: startGap(a, b) }), melodyGapSemitones: melodyGap(a, b), climbs: [climb(a.pcm), climb(b.pcm)] }]];
    })),
  }));
  const contrasts = Object.fromEntries([...new Set(pairs.map((p) => p.contrast))].map((c: Contrast) => {
    const all = pairs.filter((p) => p.contrast === c).flatMap((p) => Object.entries(p.voices).map(([v, m]) => ({ id: `${p.id}/${v}`, ...m }))), low = [...all].sort((x, y) => x.difference - y.difference)[0];
    return [c, { measured: all.length, what: all[0]?.what, neededMs: all[0]?.needed, medianDifferenceMs: round(median(all.map((m) => m.difference)), 1), smallestMs: low?.difference, smallestIn: low?.id, weak: all.filter((m) => !m.ok).map((m) => m.id), medianMelodyGapSemitones: round(median(all.map((m) => m.melodyGapSemitones)), 1) }];
  }));

  const loud = [...facts.values()].map((f) => f.lufs), spread = sd(loud), sizes = new Map(Object.values(manifest.items).map((i) => [i.file, i.bytes])), total = [...sizes.values()].reduce((a, b) => a + b, 0);
  if (spread > LIMIT.loudnessSpread) fail("all clips", `loudness varies by ${round(spread)} LU`);
  if (total > LIMIT.totalBytes) fail("all clips", `${total} bytes in total`);
  const questions = [...rises.values()].flat(), kinds: Record<string, number> = {};
  for (const i of items) { const k = i.id.split("/")[0]!; kinds[k] = (kinds[k] ?? 0) + 1; }
  const byVoice = Object.fromEntries([...Object.keys(SPEECH_VOICES), ...Object.keys(SPEAKERS)].map((v) => { const fs = items.filter((i) => i.voiceKey === v).flatMap((i) => facts.get(i.id) ?? []); return [v, { clips: fs.length, medianPitchHz: round(median(fs.map((f) => f.f0)), 0), medianLufs: round(median(fs.map((f) => f.lufs)), 1) }]; }));
  const range = (xs: number[]) => ({ min: Math.min(...xs), median: round(median(xs)), max: Math.max(...xs) });
  writeFileSync(at("evidence/audio/report.json"), `${JSON.stringify({
    passed: failures.length === 0, engine: manifest.engine, heardByAPerson: false,
    clips: facts.size, files: sizes.size, bytes: total, kinds, voices: byVoice, courseReferences: courseIds,
    loudness: { target: TARGET_LUFS, ...range(loud), mean: round(mean(loud)), sd: round(spread) }, truePeak: range([...facts.values()].map((f) => f.peak)),
    leadMs: range([...facts.values()].map((f) => f.leadMs)), tailMs: range([...facts.values()].map((f) => f.tailMs)),
    questions: { clips: rises.size, questions: questions.length, riseSemitones: range(questions) }, slow: { clips: slowRatios.length, timesLonger: range(slowRatios.map((r) => round(r))) },
    contrasts, pairs, failures,
  }, null, 1)}\n`);
  for (const f of failures.slice(0, 80)) console.error(`FAIL ${f.id}: ${f.problem}`);
  console.log(`${facts.size} clips in ${sizes.size} files, ${(total / 1e6).toFixed(2)} MB, ${failures.length} failures`);
  process.exit(failures.length ? 1 : 0);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
