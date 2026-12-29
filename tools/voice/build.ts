/**
 * `npm run voice` builds every clip with VOICEVOX. Incremental: a clip is made again only when its instructions change.
 * `npm run voice -- --only=pair/` makes just those clips and leaves the manifest alone.
 * `npm run voice -- --plan` prints what would be made. The engine is needed only when something is missing.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { recordingFile } from "../../content/source/recordings.ts";
import { VOICE_ENGINE } from "../../content/source/voices.ts";
import { readingsMatch } from "../content/reading.ts";
import { allAudioItems } from "../content/sentences.ts";
import { encodeMp3, decodeMp3, pool, readAudio } from "./codec.ts";
import { bounds, limit, loudness, median, readWav, trim, truePeak } from "./dsp.ts";
import { audioQuery, engineVersion, notationOf, phrasesFromKana, RATE, readingOf, synthesize, timeline, type Phrase, type Query } from "./engine.ts";
import { FIXES, RISE_RANGE, RISES, spokenText, type Rise } from "./overrides.ts";
import { endRise, questionSpans } from "./question.ts";
import { alignPair, makeJobs, MARGIN, PEOPLE, RECIPE, TARGET_LUFS, type Job, type Lock, type LockItem } from "./plan.ts";

const at = (p: string) => new URL(`../../${p}`, import.meta.url);
const LOCK = at("tools/voice/lock.json"), MANIFEST = at("public/audio-manifest.json"), DIR = at("public/a/"), WORKERS = Math.max(3, (process.env.VOICEVOX_URL ?? "").split(",").length);
const NEUTRAL = 8;

const save = (to: URL, text: string) => { const tmp = new URL(`${to.href}.tmp`); writeFileSync(tmp, text); renameSync(tmp, to); };
const table = (rows: Record<string, unknown>) => `{\n${Object.entries(rows).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n}`;
const saveLock = (l: Lock) => save(LOCK, `{"engine": ${JSON.stringify(l.engine)}, "recipe": ${l.recipe},\n"analysed": ${table(l.analysed)},\n"items": ${table(l.items)}}\n`);

mkdirSync(DIR, { recursive: true });
const old: Lock = existsSync(LOCK) ? JSON.parse(readFileSync(LOCK, "utf8")) : { engine: VOICE_ENGINE, recipe: RECIPE, analysed: {}, items: {} };
const analysed: Record<string, string> = old.engine === VOICE_ENGINE ? { ...old.analysed } : {};
const made = new Map(Object.values(old.items).map((i) => [i.key, i]));

let checked = false;
/** Clips from another engine version must never be mixed in silently. */
async function needEngine() {
  if (checked) return;
  const version = await engineVersion().catch(() => { throw new Error("VOICEVOX Engine is not answering. Start it, or set VOICEVOX_URL."); });
  if (!VOICE_ENGINE.endsWith(` ${version}`)) throw new Error(`expected ${VOICE_ENGINE}, the running engine is ${version}`);
  checked = true;
}

const items = allAudioItems(), ids = new Set(items.map((i) => i.id));
if (ids.size !== items.length) throw new Error("duplicate audio ids");
const texts = [...new Set(items.filter((i) => i.accent === undefined && !i.recording).map((i) => i.text))], fresh = texts.filter((t) => !(t in analysed));
if (fresh.length) {
  await needEngine();
  await pool(fresh, WORKERS, async (t) => { analysed[t] = notationOf(await audioQuery(spokenText(t), NEUTRAL)); });
}
const jobs = makeJobs(items, analysed);

/** Wrong readings stop the build before any clip is made. */
const plain = (notation: string) => notation.replace(/[^ァ-ヺー]/g, "");
const wrong = jobs.filter((j) => !readingsMatch(j.item.kana, plain(j.notation)));
if (wrong.length) { for (const j of wrong) console.error(`READING ${j.item.id}: ${j.item.text} stored ${j.item.kana}, engine ${j.notation}`); process.exit(1); }
const used = new Set(jobs.flatMap((j) => j.fixes));
for (const f of FIXES) if (!used.has(f.id)) console.warn(`unused correction: ${f.id}`);

/** Puts the rise on every question phrase. */
function shapeQuestions(phrases: Phrase[], r: Rise): Phrase[] {
  const out = structuredClone(phrases), voiced = out.flatMap((p) => p.moras).map((m) => m.pitch).filter((p) => p > 3), middle = median(voiced);
  for (const p of out) {
    if (!p.is_interrogative) continue;
    const last = p.moras.at(-1)!, before = p.moras.at(-2);
    if (r.voiced && before && /[IU]/.test(before.vowel)) { before.vowel = before.vowel.toLowerCase(); before.pitch = p.moras.at(-3)?.pitch || middle; before.vowel_length = Math.max(before.vowel_length, 0.05); }
    if (r.floor !== null || last.pitch < 3) last.pitch = Math.max(last.pitch, middle - (r.floor ?? 0.12));
    last.vowel_length = Math.max(last.vowel_length, r.hold);
    p.moras.push({ text: last.text, consonant: null, consonant_length: null, vowel: last.vowel, vowel_length: r.length, pitch: Math.min(last.pitch + r.up, 6.5) });
    p.is_interrogative = false;
  }
  return out;
}

async function make(job: Job): Promise<LockItem> {
  const { item, style } = job;
  if (item.recording) return { key: job.key, ...(await level(framed(await readAudio(fileURLToPath(recordingFile(item.recording)))), true)), voice: item.voiceKey, reading: job.notation, notation: job.notation };
  const q = await audioQuery(job.pair ? item.kana : spokenText(item.text), style);
  if (job.pair || notationOf(q) !== job.notation) q.accent_phrases = await phrasesFromKana(job.notation, style);
  if (notationOf(q) !== job.notation) throw new Error(`${item.id}: engine turned ${job.notation} into ${notationOf(q)}`);
  const reading = readingOf(q), stops = q.accent_phrases.filter((p) => p.pause_mora);
  if (stops.length !== job.pauses.length) throw new Error(`${item.id}: ${stops.length} pauses for ${job.pauses.length} marks`);
  stops.forEach((p, i) => { p.pause_mora!.vowel_length = job.pauses[i]!; });
  if (job.pair) {
    const partner = await phrasesFromKana(job.pair.other, style), [a, b] = job.pair.side === "a" ? [q.accent_phrases, partner] : [partner, q.accent_phrases];
    const trained = alignPair(job.pair.contrast, a!, b!, job.pair.sameAccent);
    if (job.pair.sound !== undefined) trained[job.pair.side]!.set(job.pair.sound);
    job.pair.pitches?.forEach((p, i) => { q.accent_phrases.flatMap((x) => x.moras)[i]!.pitch = p; });
      }
  Object.assign(q, { speedScale: item.speed * (job.take?.speed ?? 1), pitchScale: job.take?.pitch ?? 0, intonationScale: job.melody, prePhonemeLength: 0.12, postPhonemeLength: 0.2, volumeScale: 1, outputSamplingRate: RATE, outputStereo: false });
  const say = async (query: Query) => { const t = timeline(query); return trim(readWav(await synthesize(query, style)).pcm, RATE, MARGIN.lead, MARGIN.tail, t[0]!.start, t.at(-1)!.end); };

  let cut: Awaited<ReturnType<typeof say>>, rise: LockItem["rise"], said = q;
  if (q.accent_phrases.some((p) => p.is_interrogative)) {
    const asked = q.accent_phrases.map((p) => p.is_interrogative);
    let best = -Infinity;
    for (const [setting, r] of RISES.entries()) {
      const query = { ...q, accent_phrases: shapeQuestions(q.accent_phrases, r) }, sound = await say(query);
      const asks = questionSpans(timeline(query), query.accent_phrases, asked).map((t) => t.map((s) => Math.round((s - sound.offset) * 1e4) / 1e4) as [number, number]);
      const rises = asks.map(([from, to]) => endRise(sound.pcm, RATE, from, to)), worst = Math.min(...rises.map((v) => Math.min(v - RISE_RANGE[0], RISE_RANGE[1] - v)));
      if (worst > best) { best = worst; cut = sound; said = query; rise = { setting, asks }; }
      if (worst >= 0) break;
    }
  } else cut = await say(q);

  return {
    key: job.key, ...(await level(cut!.pcm)), voice: item.voiceKey, reading, notation: job.notation,
    ...(job.fixes.length && { fixes: job.fixes }), ...(rise && { rise }),
    ...(job.pair && { phones: timeline(said).map((p): [string, number, number, number] => [p.p, p.mora, ...[p.start, p.end].map((s) => Math.round((s - cut!.offset) * 1e4) / 1e4) as [number, number]]) }),
  };
}

/** Cuts a recording of a person to fixed margins. The fades lie outside the sound. */
function framed(x: Float32Array): Float32Array {
  const { end } = bounds(x, RATE, PEOPLE.below), start = Math.max(bounds(x, RATE, PEOPLE.below).start, bounds(x, RATE, 36).start - Math.round(PEOPLE.breath * RATE)), lead = Math.round(PEOPLE.lead * RATE), tail = Math.round(PEOPLE.tail * RATE), out = new Float32Array(end - start + lead + tail);
  for (let i = 0; i < out.length; i++) out[i] = (x[start - lead + i] ?? 0) * Math.min(1, i / (lead * 0.8), (out.length - 1 - i) / (tail * 0.8));
  return out;
}

/** Evens the loudness, saves the clip and checks the result as a player hears it. */
async function level(sound: Float32Array, person = false): Promise<Pick<LockItem, "file" | "ms" | "bytes" | "sha256">> {
  // Where a person's peaks stand high above the rest, the clip stays a little quieter rather than being pressed flat.
  const is = loudness(sound, RATE), high = truePeak(sound) + TARGET_LUFS - is + 1.8, target = TARGET_LUFS - (person ? Math.min(PEOPLE.quieter, Math.max(0, high)) : 0);
  let gain = 10 ** ((target - is) / 20), mp3: Buffer, pcm: Float32Array;
  for (let pass = 0, ceiling = -1.8; ; pass++) {
    mp3 = await encodeMp3(limit(sound.map((v) => v * gain), RATE, ceiling, person), person ? PEOPLE.kbps : undefined);
    pcm = await decodeMp3(mp3);
    const off = target - loudness(pcm, RATE), over = truePeak(pcm) + 1.1;
    if ((Math.abs(off) < 0.25 && over <= 0) || pass === (person ? 14 : 5)) break;
    gain *= 10 ** (off / 20);
    if (over > 0) ceiling -= over + 0.1;
  }
  const sha256 = createHash("sha256").update(mp3).digest("hex"), file = `a/${sha256.slice(0, 16)}.mp3`;
  writeFileSync(at(`public/${file}`), mp3);
  return { file, ms: Math.round((pcm.length / RATE) * 1000), bytes: mp3.length, sha256 };
}

const ready = (j: Job) => { const m = made.get(j.key); return m && existsSync(at(`public/${m.file}`)) ? m : undefined; };
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "";
const missing = [...new Map(jobs.filter((j) => !ready(j) && j.item.id.startsWith(only)).map((j) => [j.key, j])).values()];
console.log(`${jobs.length} clips, ${missing.length} to make`);
if (process.argv.includes("--plan")) { for (const j of missing) console.log(j.item.id, j.item.voiceKey, j.notation); process.exit(0); }

const lockNow = (): Lock => ({
  engine: VOICE_ENGINE, recipe: RECIPE, analysed: Object.fromEntries(texts.map((t) => [t, analysed[t]!])),
  items: Object.fromEntries(jobs.flatMap((j) => { const m = made.get(j.key); return m ? [[j.item.id, { ...m, voice: j.item.voiceKey }]] : []; })),
});
if (missing.length) {
  if (missing.some((j) => !j.item.recording)) await needEngine();
  let done = 0;
  await pool(missing, WORKERS, async (j) => {
    made.set(j.key, await make(j));
    if (++done % 100 === 0) { console.log(`${done} / ${missing.length}`); saveLock(lockNow()); }
  });
}
const lock = lockNow();
saveLock(lock);
if (only) process.exit(0);
save(MANIFEST, `{"engine": ${JSON.stringify(VOICE_ENGINE)},\n"items": ${table(Object.fromEntries(Object.entries(lock.items).map(([id, i]) => [id, { file: i.file, ms: i.ms, bytes: i.bytes, sha256: i.sha256, voice: i.voice, reading: i.reading }])))}}\n`);
const keep = new Set(Object.values(lock.items).map((i) => i.file.slice(2))), orphans = readdirSync(DIR).filter((f) => !keep.has(f));
for (const f of orphans) rmSync(new URL(f, DIR));
const bytes = new Map(Object.values(lock.items).map((i) => [i.file, i.bytes]));
console.log(`${bytes.size} files, ${([...bytes.values()].reduce((a, b) => a + b, 0) / 1e6).toFixed(2)} MB, ${orphans.length} orphans removed`);
