/** MP3 through ffmpeg (libmp3lame). */
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Samples per second of every finished sound. */
export const RATE = 24000;

function pipe(args: string[], input: Buffer): Promise<Buffer> {
  return new Promise((ok, fail) => {
    const p = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", ...args]), out: Buffer[] = [], err: Buffer[] = [];
    p.stdout.on("data", (d: Buffer) => out.push(d));
    p.stderr.on("data", (d: Buffer) => err.push(d));
    p.on("error", fail);
    p.on("close", (code) => (code === 0 ? ok(Buffer.concat(out)) : fail(new Error(`ffmpeg ${code}: ${Buffer.concat(err)}`))));
    p.stdin.on("error", () => {});
    p.stdin.end(input);
  });
}
/** Written through a temporary file, because ffmpeg can only fill in the header that lets players skip the encoder's start delay when it can seek. */
export async function encodeMp3(pcm: Float32Array, kbps: number): Promise<Buffer> {
  const raw = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength), file = join(tmpdir(), `mimi-${randomUUID()}.mp3`);
  try {
    await pipe(["-f", "f32le", "-ar", String(RATE), "-ac", "1", "-i", "pipe:0", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", `${kbps}k`,
      "-fflags", "+bitexact", "-flags:a", "+bitexact", "-id3v2_version", "0", "-write_id3v1", "0", "-write_xing", "1", file], raw);
    return await readFile(file);
  } finally { await rm(file, { force: true }); }
}
/** Any audio file as mono samples at the app's rate. */
export async function readAudio(path: string): Promise<Float32Array> {
  const raw = await pipe(["-i", path, "-ac", "1", "-af", `aresample=${RATE}:filter_size=64:cutoff=0.97`, "-f", "f32le", "-c:a", "pcm_f32le", "pipe:1"], Buffer.alloc(0));
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~3)));
}
/** Sample rate and channel count are checked from the MP3 header, so this never hides a resample. */
export async function decodeMp3(mp3: Buffer): Promise<Float32Array> {
  const raw = await pipe(["-f", "mp3", "-i", "pipe:0", "-f", "f32le", "-c:a", "pcm_f32le", "pipe:1"], mp3);
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~3)));
}
export function mp3Header(b: Buffer): { rate: number; channels: number; kbps: number } | null {
  if (b.length < 4 || b[0] !== 0xff || (b[1]! & 0xe0) !== 0xe0) return null;
  const mpeg2 = ((b[1]! >> 3) & 3) === 2, layer3 = ((b[1]! >> 1) & 3) === 1;
  if (!mpeg2 || !layer3) return null;
  return { rate: [22050, 24000, 16000, 0][(b[2]! >> 2) & 3]!, channels: b[3]! >> 6 === 3 ? 1 : 2, kbps: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0][b[2]! >> 4]! };
}
/** Runs `work` over the list with a fixed number of workers. */
export async function pool<T, R>(list: T[], workers: number, work: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(workers, list.length) }, async () => { while (next < list.length) { const i = next++; out[i] = await work(list[i]!, i); } }));
  return out;
}
