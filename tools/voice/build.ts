/**
 * `npm run voice` builds every clip: it cuts and levels the files in content/source/recordings and content/source/speech.
 * Incremental: a clip is made again only when its instructions or its source file change.
 * `npm run voice -- --only=pair/` makes just those clips and leaves the manifest alone.
 * `npm run voice -- --plan` prints what would be made.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { SPEECH_MODEL } from "../../content/source/speech.ts";
import { allAudioItems } from "../content/sentences.ts";
import { encodeMp3, decodeMp3, pool, RATE, readAudio } from "./codec.ts";
import { bounds, brighten, deepClean, lastPulse, limit, loudness, softEnd, truePeak } from "./dsp.ts";
import { makeJobs, RECIPE, TARGET_LUFS, type Job, type Lock, type LockItem, PEOPLE } from "./plan.ts";

const at = (p: string) => new URL(`../../${p}`, import.meta.url);
const LOCK = at("tools/voice/lock.json"), MANIFEST = at("public/audio-manifest.json"), DIR = at("public/a/"), WORKERS = 3;

const save = (to: URL, text: string) => { const tmp = new URL(`${to.href}.tmp`); writeFileSync(tmp, text); renameSync(tmp, to); };
const table = (rows: Record<string, unknown>) => `{\n${Object.entries(rows).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n}`;
const saveLock = (l: Lock) => save(LOCK, `{"engine": ${JSON.stringify(l.engine)}, "recipe": ${l.recipe},\n"items": ${table(l.items)}}\n`);

mkdirSync(DIR, { recursive: true });
const old: Lock = existsSync(LOCK) ? JSON.parse(readFileSync(LOCK, "utf8")) : { engine: SPEECH_MODEL, recipe: RECIPE, items: {} };
const made = new Map(Object.values(old.items).map((i) => [i.key, i]));

const items = allAudioItems(), ids = new Set(items.map((i) => i.id));
if (ids.size !== items.length) throw new Error("duplicate audio ids");
const jobs = makeJobs(items);

async function make({ key, item, notation, source }: Job): Promise<LockItem> {
  const sound = await readAudio(fileURLToPath(source.file)), { pcm, offset } = framed(source.as.clean ? deepClean(sound, RATE, source.as.clean) : source.as.bright ? brighten(sound, RATE, source.as.bright) : sound), at = (s: number) => Math.round((s + offset) * 1e4) / 1e4;
  const soft = "softEnd" in source.as && !source.asks, ready = soft ? softEnd(pcm, RATE) : pcm;
  let { heard, ...file } = await level(ready, source.as);
  // Brightening and MP3 can push the last pulse of a voice over the edge that voice:verify refuses, so the finished sound is looked at once more.
  const late = soft ? lastPulse(heard, RATE) : null;
  if (late) ({ heard, ...file } = await level(softEnd(ready, RATE, late), source.as));
  return { key, ...file, voice: item.voiceKey, reading: notation, notation, ...(source.asks && { asks: source.asks.map(([from, to]): [number, number] => [Math.max(0, at(from)), at(to)]) }) };
}

// A question may end in a jump of its own, so softEnd leaves questions alone.
/** Cuts a finished sound to fixed margins. The fades lie outside the sound. `offset` is what to add to a time in the source, in seconds. */
function framed(x: Float32Array): { pcm: Float32Array; offset: number } {
  const { end } = bounds(x, RATE, PEOPLE.below), start = Math.max(bounds(x, RATE, PEOPLE.below).start, bounds(x, RATE, 36).start - Math.round(PEOPLE.breath * RATE)), lead = Math.round(PEOPLE.lead * RATE), tail = Math.round(PEOPLE.tail * RATE), out = new Float32Array(end - start + lead + tail);
  for (let i = 0; i < out.length; i++) out[i] = (x[start - lead + i] ?? 0) * Math.min(1, i / (lead * 0.8), (out.length - 1 - i) / (tail * 0.8));
  return { pcm: out, offset: (lead - start) / RATE };
}

/** Evens the loudness, saves the clip and checks the result as a player hears it. */
async function level(sound: Float32Array, as: Job["source"]["as"]): Promise<Pick<LockItem, "file" | "ms" | "bytes" | "sha256"> & { /** As a player hears it. */ heard: Float32Array }> {
  // Where a natural voice's peaks stand high above the rest, the clip stays a little quieter rather than being pressed flat.
  const is = loudness(sound, RATE), high = truePeak(sound) + TARGET_LUFS - is + 1.8, target = TARGET_LUFS - Math.min(as.quieter, Math.max(0, high));
  let gain = 10 ** ((target - is) / 20), mp3: Buffer, pcm: Float32Array;
  for (let pass = 0, ceiling = -1.8; ; pass++) {
    mp3 = await encodeMp3(limit(sound.map((v) => v * gain), RATE, ceiling, true), as.kbps);
    pcm = await decodeMp3(mp3);
    const off = target - loudness(pcm, RATE), over = truePeak(pcm) + 1.1;
    if ((Math.abs(off) < 0.25 && over <= 0) || pass === 14) break;
    gain *= 10 ** (off / 20);
    if (over > 0) ceiling -= over + 0.1;
  }
  const sha256 = createHash("sha256").update(mp3).digest("hex"), file = `a/${sha256.slice(0, 16)}.mp3`;
  writeFileSync(at(`public/${file}`), mp3);
  return { file, ms: Math.round((pcm.length / RATE) * 1000), bytes: mp3.length, sha256, heard: pcm };
}

const ready = (j: Job) => { const m = made.get(j.key); return m && existsSync(at(`public/${m.file}`)) ? m : undefined; };
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "";
const missing = [...new Map(jobs.filter((j) => !ready(j) && j.item.id.startsWith(only)).map((j) => [j.key, j])).values()];
console.log(`${jobs.length} clips, ${missing.length} to make`);
if (process.argv.includes("--plan")) { for (const j of missing) console.log(j.item.id, j.item.voiceKey, j.notation); process.exit(0); }

const lockNow = (): Lock => ({
  engine: SPEECH_MODEL, recipe: RECIPE,
  items: Object.fromEntries(jobs.flatMap((j) => { const m = made.get(j.key); return m ? [[j.item.id, { ...m, voice: j.item.voiceKey }]] : []; })),
});
if (missing.length) {
  let done = 0;
  await pool(missing, WORKERS, async (j) => {
    made.set(j.key, await make(j));
    if (++done % 100 === 0) { console.log(`${done} / ${missing.length}`); saveLock(lockNow()); }
  });
}
const lock = lockNow();
saveLock(lock);
if (only) process.exit(0);
save(MANIFEST, `{"engine": ${JSON.stringify(SPEECH_MODEL)},\n"items": ${table(Object.fromEntries(Object.entries(lock.items).map(([id, i]) => [id, { file: i.file, ms: i.ms, bytes: i.bytes, sha256: i.sha256, voice: i.voice, reading: i.reading }])))}}\n`);
const keep = new Set(Object.values(lock.items).map((i) => i.file.slice(2))), orphans = readdirSync(DIR).filter((f) => !keep.has(f));
for (const f of orphans) rmSync(new URL(f, DIR));
const bytes = new Map(Object.values(lock.items).map((i) => [i.file, i.bytes]));
console.log(`${bytes.size} files, ${([...bytes.values()].reduce((a, b) => a + b, 0) / 1e6).toFixed(2)} MB, ${orphans.length} orphans removed`);
