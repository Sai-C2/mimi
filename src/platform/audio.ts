import type { AudioManifest } from "../types.ts";
import type { AudioEngine, AudioSnapshot } from "./audio.contract.ts";
import { takeChanged, sessionForPlayback } from "./audio-session.ts";

/*
 * One sound at a time through Web Audio. Nothing here sets media titles, so the lock screen can never show an answer.
 * iOS suspends or "interrupts" the audio context when the phone locks, a call comes in or another app takes over, and
 * sometimes a resume never finishes or the clock stands still while the state says "running". Each case is handled below.
 */
type Result = "ended" | "stopped" | "error";
type Run = { live: boolean; /** Silences whatever is sounding now. */ silence(): void; end(): void; ended: Promise<"stopped"> };

const RESUME_MS = 700, LOAD_MS = 15_000, POLL_MS = 250, STUCK = 3, GIVE_UP = 9;
/** Matches iPhone hardware, so playback needs no second resampling. */
const RATE = 48_000;
/** About three minutes of decoded speech. */
const MAX_DECODED = 36e6;
const MISSING = "This sound is not on your iPhone yet. Connect to the internet, then try again.";
const DAMAGED = "This sound file could not be opened. Try again.";
const PAUSED = "Your iPhone paused the sound. Try again.";

class SoundError extends Error {}
const baseUrl = (file: string) => new URL(file, document.baseURI).href;
const within = <T>(p: Promise<T>, ms: number, message: string) => {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new SoundError(message)), ms); })]).finally(() => clearTimeout(t));
};

/* ───────── State ───────── */
let snap: AudioSnapshot = { state: "idle", id: null };
const listeners = new Set<(s: AudioSnapshot) => void>();
const emit = (s: AudioSnapshot) => { snap = s; for (const f of [...listeners]) f(s); };

let current: Run | null = null;
function begin(): Run {
  finish();
  let end!: () => void;
  const ended = new Promise<"stopped">((r) => { end = () => r("stopped"); });
  return (current = { live: true, silence() {}, end, ended });
}
/** Ends the current run as "stopped". Its promise settles even if it was still loading. */
function finish() {
  const r = current;
  current = null;
  if (r) { r.live = false; r.silence(); r.end(); }
}

/* ───────── Context ───────── */
let ctx: AudioContext | null = null;
/** The context stopped answering. The next tap makes a new one. */
let dead = false;
let waking: Promise<boolean> | null = null;

const isTap = () => navigator.userActivation?.isActive ?? true;

function renew(): AudioContext {
  const old = ctx;
  ctx = new AudioContext();
  dead = false; waking = null;
  if (old && old.state !== "closed") void old.close().catch(() => {});
  // iOS only counts a context as unlocked once something has played in it.
  const s = ctx.createBufferSource();
  s.buffer = ctx.createBuffer(1, 1, 22_050); s.connect(ctx.destination); s.start();
  return ctx;
}

/** True once the context runs. Asks again, because a resume on iOS may never settle. */
function resume(c: AudioContext): Promise<boolean> {
  return new Promise((done) => {
    const check = () => { if (c.state === "running") end(true); };
    const end = (ok: boolean) => { clearTimeout(t); clearInterval(p); c.removeEventListener("statechange", check); done(ok); };
    const t = setTimeout(() => end(c.state === "running"), RESUME_MS), p = setInterval(check, 50);
    c.addEventListener("statechange", check);
    c.resume().then(check, () => {});
    check();
  });
}

/** Must run synchronously inside a tap to count as one. Without a tap it only tries, and leaves the rest to the next tap. */
async function wake(): Promise<boolean> {
  sessionForPlayback();
  const tap = isTap();
  if (!ctx || ctx.state === "closed" || (tap && (dead || takeChanged()))) {
    try { renew(); } catch { return false; }
  }
  const c = ctx!;
  if (c.state === "running" && !dead) return true;
  if (tap && waking) void c.resume().catch(() => {});
  const job = (waking ??= resume(c));
  const ok = await job;
  if (waking === job) waking = null;
  if (ok) return true;
  if (ctx !== c) return wake();
  dead = true;
  // The resume hung. A tap still counts for a moment, so try a fresh context right away.
  if (!tap) return false;
  try { return (dead = !(await resume(renew()))) === false; } catch { return false; }
}

if (typeof document !== "undefined") {
  const back = () => { if (document.visibilityState === "visible" && ctx && ctx.state !== "running") void wake(); };
  document.addEventListener("visibilitychange", back);
  addEventListener("pageshow", back);
}

/* ───────── Files ───────── */
let manifest: Promise<AudioManifest> | null = null;
const decoded = new Map<string, AudioBuffer>(), pending = new Map<string, Promise<AudioBuffer>>();
let decodedBytes = 0;
const sizeOf = (b: AudioBuffer) => b.length * b.numberOfChannels * 4;

async function get(url: string): Promise<Response> {
  const r = await fetch(url).catch(() => null);
  if (!r?.ok) throw new SoundError(MISSING);
  return r;
}
const readManifest = () => (manifest ??= get(baseUrl("audio-manifest.json")).then((r) => r.json() as Promise<AudioManifest>).catch((e) => { manifest = null; throw e instanceof SoundError ? e : new SoundError(MISSING); }));
const decode = (bytes: ArrayBuffer) => new OfflineAudioContext(1, 1, RATE).decodeAudioData(bytes).catch(() => { throw new SoundError(DAMAGED); });

function remember(id: string, b: AudioBuffer) {
  decoded.set(id, b); decodedBytes += sizeOf(b);
  for (const [old, buf] of decoded) {
    if (decodedBytes <= MAX_DECODED || old === id) break;
    decoded.delete(old); decodedBytes -= sizeOf(buf);
  }
}
function load(id: string): Promise<AudioBuffer> {
  const ready = decoded.get(id);
  if (ready) { decoded.delete(id); decoded.set(id, ready); return Promise.resolve(ready); }
  let job = pending.get(id);
  if (!job) {
    job = within((async () => {
      const item = (await readManifest()).items[id];
      if (!item) throw new SoundError(MISSING);
      return decode(await (await get(baseUrl(item.file))).arrayBuffer());
    })(), LOAD_MS, MISSING).then((b) => { remember(id, b); return b; }).finally(() => pending.delete(id));
    pending.set(id, job);
  }
  return job;
}

/* ───────── Playing ───────── */
const fail = (run: Run, id: string, error: string): Result => {
  if (!run.live) return "stopped";
  run.silence(); current = null; run.live = false;
  emit({ state: "error", id, error });
  return "error";
};

/** Plays one decoded buffer to its end and watches that the clock really moves. */
function sound(run: Run, id: string, buffer: AudioBuffer, rate: number): Promise<Result> {
  return new Promise((done) => {
    let c!: AudioContext, node: AudioBufferSourceNode | null = null, startedAt = 0, offset = 0, last = 0, stuck = 0, renewed = false;
    const start = () => {
      c = ctx!; node = c.createBufferSource();
      node.buffer = buffer; node.playbackRate.value = rate; node.connect(c.destination);
      node.onended = () => end("ended");
      startedAt = last = c.currentTime; stuck = 0;
      node.start(0, offset);
    };
    const drop = () => { if (!node) return; node.onended = null; try { node.stop(); } catch { /* never started */ } node.disconnect(); node = null; };
    const end = (r: Result) => { clearInterval(timer); drop(); run.silence = () => {}; done(r); };
    const timer = setInterval(() => {
      const now = c.currentTime;
      if (now !== last) {
        last = now; stuck = 0;
        if (now > startedAt + (buffer.duration - offset) / rate + 0.5) end("ended"); // the event was lost
        return;
      }
      if (document.visibilityState === "hidden") { stuck = 0; return; }
      stuck++;
      if (stuck === STUCK && c.state !== "running") void wake();
      else if (stuck === STUCK && !renewed) {
        // Says it runs, but nothing moves. Carry on from the same place in a new context.
        renewed = true; offset += (last - startedAt) * rate; drop();
        try { const n = renew(); void n.resume().catch(() => {}); start(); } catch { stuck = GIVE_UP; }
      }
      if (stuck >= GIVE_UP) { dead = true; end(fail(run, id, PAUSED)); }
      else if (ctx !== c && node) { offset += (last - startedAt) * rate; drop(); try { start(); } catch { dead = true; end(fail(run, id, PAUSED)); } }
    }, POLL_MS);
    run.silence = () => { clearInterval(timer); drop(); };
    try { start(); } catch { dead = true; end(fail(run, id, PAUSED)); }
  });
}

/** `quiet` skips the loading state between the lines of a list when the next line is ready. */
async function one(run: Run, id: string, get: () => Promise<AudioBuffer>, rate: number, quiet = false, onStart?: () => void): Promise<Result> {
  if (!quiet || !decoded.has(id)) emit({ state: "loading", id });
  const awake = wake();
  let buffer: AudioBuffer;
  try { buffer = await get(); } catch (e) { return fail(run, id, e instanceof SoundError ? e.message : DAMAGED); }
  if (!run.live) return "stopped";
  if (!(await awake) && !(await wake())) return fail(run, id, PAUSED);
  if (!run.live) return "stopped";
  emit({ state: "playing", id });
  onStart?.();
  return run.live ? sound(run, id, buffer, rate) : "stopped";
}

/** Resolves as "stopped" as soon as the run is replaced, whatever it was waiting for. */
async function settle(run: Run, work: Promise<Result>): Promise<Result> {
  const r = await Promise.race([work, run.ended]);
  if (r === "ended" && current === run) { current = null; run.live = false; emit({ state: "idle", id: null }); }
  return r;
}

/** Last resort for a recording that Web Audio cannot open. */
function element(run: Run, id: string, blob: Blob): Promise<Result> {
  return new Promise((done) => {
    const url = URL.createObjectURL(blob), el = new Audio(url);
    const end = (r: Result) => { el.onended = el.onerror = null; el.pause(); URL.revokeObjectURL(url); run.silence = () => {}; done(r); };
    run.silence = () => end("stopped");
    el.onended = () => end("ended");
    const broken = () => { if (run.live) end(fail(run, id, "Your recording could not be played. Record it again.")); };
    el.onerror = broken;
    el.play().then(() => { if (run.live) emit({ state: "playing", id }); }, broken);
  });
}

export const audio: AudioEngine = {
  async unlock() { await wake(); },

  play(id, opts) {
    const run = begin();
    return settle(run, one(run, id, () => load(id), opts?.rate ?? 1));
  },

  playAll(ids, { gapMs = 0, onItem } = {}) {
    const run = begin();
    return settle(run, (async (): Promise<Result> => {
      if (!ids.length) return fail(run, "", MISSING);
      for (const [i, id] of ids.entries()) {
        if (i && gapMs) await new Promise((r) => setTimeout(r, gapMs));
        if (!run.live) return "stopped";
        if (ids[i + 1]) void load(ids[i + 1]).catch(() => {});
        const r = await one(run, id, () => load(id), 1, i > 0, () => onItem?.(i));
        if (r !== "ended") return r;
      }
      return "ended";
    })());
  },

  playBlob(blob, id = "blob") {
    const run = begin();
    return settle(run, (async (): Promise<Result> => {
      emit({ state: "loading", id });
      const awake = wake(), buffer = await blob.arrayBuffer().then(decode).catch(() => null);
      if (!run.live) return "stopped";
      if (buffer) { await awake; return one(run, id, async () => buffer, 1); }
      return element(run, id, blob);
    })());
  },

  stop() { finish(); if (snap.state !== "idle") emit({ state: "idle", id: null }); },

  preload(ids) { void (async () => { for (const id of ids) await load(id).catch(() => {}); })(); },

  subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  snapshot: () => snap,
};
