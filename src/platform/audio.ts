import type { AudioManifest } from "../types.ts";
import type { AudioEngine, AudioSnapshot, Effect } from "./audio.contract.ts";
import { sessionForPlayback } from "./audio-session.ts";

/*
 * One sound at a time through an ordinary audio element, the way iOS plays any other recording.
 * Until 28 December 2026 this was live Web Audio. On the owner's iPhone that turned gravelly after a few words, although
 * what the app handed over was clean: iOS then asks the page for sound in slices of under 3 ms and has no reserve when one is late.
 * An element gets the whole sound in advance.
 * On 30 December 2026 the owner heard the same clips as smooth in one long video and as choppy here. The difference is that this app starts and
 * stops the phone's sound for every word, which is the likely cause but not a proven one. So a player that sounds all but nothing now runs underneath while Mimi is in use, and words are handed
 * over at the phone's own rate and only when they are fully loaded. Nothing here sets media titles, so the lock screen can never show an answer.
 * iOS pauses the element when the phone locks, a call comes in or another app takes over, and it only lets an element
 * play by itself once a tap has started it. Each case is handled below.
 */
type Result = "ended" | "stopped" | "error";
type Run = { live: boolean; /** What the speech player holds. */ sounding: Sound | null; /** Silences whatever is sounding now. */ silence(): void; /** Carries on after a pause that the phone made. */ again(): void; end(): void; ended: Promise<"stopped"> };

const LOAD_MS = 15_000, /** Longest wait for the player to say that a sound is loaded, and for the phone's sound to come on. */ HANDOVER_MS = 1000, /** And how much longer when the phone was asked for its sound and has not answered. */ SLOW_START_MS = 1500, POLL_MS = 250, /** Looks without any movement before a sound that was moving is started again. */ STUCK = 3, /** And before one that never moved is: headphones can take a second to wake. */ SLOW = 8, TRIES = 3;
/** The usual rate of an iPhone. Sounds are opened at it, so the phone has least to convert while they play. */
const FULL_RATE = 48_000;
/** Silence before every sound, so a speaker or headphones that need a moment to wake never swallow the first consonant. */
const LEAD = 0.2, /** And after it, so its last sound is out before the player stops. */ TAIL = 0.15;
/** About four minutes of opened clips. */
const MAX_READY = 24e6;
const MISSING = "This sound is not on your iPhone yet. Connect to the internet, then try again.";
const SLOW_LOAD = "This sound took too long to load. Try again.";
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
  // The learner pressed Play: that wins at once. An effect of the same press (a verdict that replays the word) still rings first.
  if (byHand && performance.now() - askedAt > SAME_PRESS) silenceEffects();
  finish();
  let end!: () => void;
  const ended = new Promise<"stopped">((r) => { end = () => r("stopped"); });
  return (current = { live: true, sounding: null, silence() {}, again() {}, end, ended });
}
/** Ends the current run as "stopped". Its promise settles even if it was still loading. */
function finish() {
  const r = current;
  current = null;
  if (r) { r.live = false; r.silence(); r.end(); }
}

/* ───────── Players ───────── */
/** A finished sound in memory. */
export type Sound = { url: string; seconds: number; bytes: number };
export function wav(samples: Float32Array, rate: number, lead = LEAD, tail = TAIL): Sound {
  const skip = Math.round(lead * rate), n = skip + samples.length + Math.round(tail * rate), v = new DataView(new ArrayBuffer(44 + n * 2));
  const text = (at: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(at + i, t.charCodeAt(i)); };
  text(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); text(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + (skip + i) * 2, Math.round(Math.max(-1, Math.min(1, samples[i]!)) * 32_767), true);
  return { url: URL.createObjectURL(new Blob([v.buffer], { type: "audio/wav" })), seconds: n / rate, bytes: v.byteLength };
}

type Player = { el: HTMLAudioElement; /** A tap has started it, so iOS lets it play by itself from then on. */ open: boolean };
let speech: Player | null = null, chime: Player | null = null;
let hush: Sound | null = null;
/** The speech player stopped answering. The next tap makes a new one. */
let dead = false;

/** True while the code of a tap that called `unlock` runs: a sound that starts now was asked for by the learner. */
let byHand = false;
const isTap = () => navigator.userActivation?.isActive ?? true;
/** Starts a player. `no` runs when iOS wants a tap first: the next tap has to open that player again. Other trouble is left to the caller, who watches the clock. */
const quietly = (el: HTMLAudioElement, no: () => void, yes = () => {}) => { try { void el.play()?.then(yes, (e: unknown) => { if ((e as Error | null)?.name === "NotAllowedError") no(); }); } catch { /* the same */ } };
const player = (): Player => { const el = new Audio(); el.preload = "auto"; return { el, open: false }; };
/** Leaves nothing in a player that the lock screen or a headphone button could start. */
const strip = (el: HTMLAudioElement) => { el.pause(); el.removeAttribute("src"); el.load(); };

/* ───────── Keeping the phone's sound on ───────── */
/** Runs underneath from the first tap until Mimi has been quiet for a while, so the phone does not switch its sound on and off around every word. */
let base: Player | null = null, faint: Sound | null = null;
const QUIET_MS = 45_000;
/** When the phone's sound last came on. Infinity: it was asked for and has not come yet. */
let cameOn = -Infinity;
/** How many words in a row had to play without it. After GIVE_UP of them words stop waiting for it for a minute. */
let stalls = 0, stalledAt = -Infinity;
const GIVE_UP = 4, AGAIN_MS = 60_000;
const givenUp = () => stalls >= GIVE_UP && performance.now() - stalledAt < AGAIN_MS;
/** Where it was at the last look, and when it last moved. */
let pulse = { at: -1, moved: -Infinity };
const lookAfresh = () => { pulse = { at: -1, moved: -Infinity }; };
let resting: ReturnType<typeof setTimeout> | undefined;
/** One step of 32,768 up or down is far below hearing. It is a minute long, because starting over could disturb a word that is playing. */
const hum = () => {
  if (faint) return faint;
  const second = Float32Array.from({ length: FULL_RATE }, () => (Math.floor(Math.random() * 3) - 1) / 32_767), all = new Float32Array(60 * FULL_RATE);
  for (let i = 0; i < 60; i++) all.set(second, i * FULL_RATE);
  return (faint = wav(all, FULL_RATE, 0, 0));
};
const awake = () => !!base && !base.el.paused;
const comingOn = () => awake() && performance.now() - cameOn < COLD_MS;
function keepOn() {
  clearTimeout(resting); resting = setTimeout(rest, QUIET_MS);
  if (document.visibilityState === "hidden") return;
  if (awake() || givenUp()) return;
  // Its sound handed over again did not help, so this tap makes a new one.
  if (stalls > 1 && isTap() && base) { strip(base.el); base = null; }
  base ??= player();
  if (!base.open && !isTap()) return;
  const mine = base;
  mine.open = true; cameOn = Infinity;
  if (!mine.el.src) { mine.el.loop = true; mine.el.src = hum().url; }
  mine.el.play()?.then(() => { cameOn = performance.now(); }, (e: unknown) => { cameOn = -Infinity; if ((e as Error | null)?.name === "NotAllowedError") mine.open = false; });
}
/** The phone's sound is on: the silent player had its head start and moved just now. True as well when there is nothing to wait for. Has to be asked more than once. */
function isOn(): boolean {
  if (!base?.open || givenUp()) return true;
  const { currentTime } = base.el, now = performance.now();
  if (awake() && currentTime !== pulse.at) pulse = { at: currentTime, moved: pulse.at < 0 ? -Infinity : now };
  return awake() && now - cameOn >= COLD_MS && now - pulse.moved < 30;
}
function rest() {
  clearTimeout(resting);
  if (current?.sounding) { resting = setTimeout(rest, QUIET_MS); return; }
  if (base && !base.el.paused) base.el.pause();
}

/** Must run synchronously inside a tap to count as one. Without a tap it only makes the players, and leaves the rest to the next tap. */
function wake() {
  sessionForPlayback();
  const tap = isTap();
  if (dead && tap && !current?.sounding) { speech = null; dead = false; }
  speech ??= player(); chime ??= player();
  keepOn();
  if (!tap) return;
  for (const p of [speech, chime]) {
    if (p.open || (p === speech && current?.sounding)) continue;
    p.open = true;
    if (!p.el.paused) continue;
    hush ??= wav(new Float32Array(0), FULL_RATE, 0.1, 0);
    p.el.src = hush.url;
    // A real sound may replace this one at once. Only a plain refusal means the tap did not count.
    p.el.play()?.catch((e: unknown) => { if ((e as Error | null)?.name === "NotAllowedError") p.open = false; });
  }
}

if (typeof document !== "undefined") {
  const turn = () => {
    if (document.visibilityState === "visible") { stalls = 0; if (current?.sounding) keepOn(); return current?.again(); }
    clearTimeout(resting); if (base) strip(base.el);
    // Nothing plays behind a locked screen, and no player keeps a sound that could be started from there.
    // A word that was interrupted is handed over again when Mimi is back.
    silenceEffects(); next = null;
    for (const p of [speech, chime]) if (p) strip(p.el);
  };
  document.addEventListener("visibilitychange", turn);
  addEventListener("pageshow", turn);
}

/* ───────── Sound effects ───────── */
/** One struck note: pitch, start and ring in seconds, and level. */
type Note = { hz: number; at: number; ring: number; level: number };
const semis = (n: number) => 2 ** (n / 12);
/** A run of right answers climbs this scale, five steps at most. */
const CLIMB = [0, 2, 4, 7, 9];
const EFFECTS: Record<Effect, (step: number) => Note[]> = {
  right: (step) => { const k = 659.26 * semis(CLIMB[step]!); return [{ hz: k, at: 0, ring: 0.22, level: 0.13 }, { hz: k * semis(7), at: 0.085, ring: 0.42, level: 0.14 }]; },
  wrong: () => [{ hz: 233.08, at: 0, ring: 0.2, level: 0.2 }, { hz: 174.61, at: 0.11, ring: 0.3, level: 0.2 }],
  done: () => [523.25, 659.26, 783.99, 1046.5, 1318.51].map((hz, i) => ({ hz, at: i * 0.1, ring: i === 4 ? 1.1 : 0.5, level: 0.12 })),
};
/** Each note rises in 8 ms and dies away, with a little of its third partial. */
export function strike(notes: Note[], rate = FULL_RATE): Float32Array {
  const out = new Float32Array(Math.ceil(Math.max(...notes.map((n) => n.at + n.ring)) * rate)), rise = 0.008, floor = 0.0001;
  for (const n of notes) for (const [partial, share] of [[1, 1], [3, 0.12]] as const) {
    const top = n.level * share, from = Math.round(n.at * rate), w = 2 * Math.PI * n.hz * partial;
    for (let i = 0; i < n.ring * rate && from + i < out.length; i++) {
      const t = i / rate, level = t < rise ? floor * (top / floor) ** (t / rise) : top * (floor / top) ** ((t - rise) / (n.ring - rise));
      out[from + i]! += Math.sin(w * t) * level;
    }
  }
  return out;
}
const struck = new Map<string, Sound>();
/*
 * Speech and effects take turns, by the real end of each. An effect that comes during speech waits for its end, and speech that comes
 * during an effect waits too. When the speech is cut short, a fresh effect rings before what follows (a verdict, then the word again).
 * An older one is left out, because the learner has moved on.
 */
const SAME_PRESS = 100, FRESH = 300, LATE = 3000;
/** Speech is coming out now. */
let speaking = false;
/** Head start for the phone's sound when it was off. */
const COLD_MS = 150;
/** Set while an effect rings. It fires when the phone never reports the end. */
let ringing: ReturnType<typeof setTimeout> | null = null;
let queued: Sound | null = null, askedAt = -Infinity;
/** Speech that starts when the effect is over. */
let next: (() => void) | null = null;

function ring(s: Sound) {
  if (document.visibilityState === "hidden") return;
  const { el } = chime!, t = performance.now(), mine = (ringing = setTimeout(rung, (comingOn() ? HANDOVER_MS : 0) + s.seconds * 1000 + 700));
  el.src = s.url;
  el.onended = () => { if (el.ended) rung(); }; el.onerror = rung;
  const go = () => {
    if (ringing !== mine) return;
    // The first note would be lost while the phone's sound comes on.
    if (comingOn() && performance.now() - t < HANDOVER_MS) { setTimeout(go, 20); return; }
    quietly(el, () => { chime!.open = false; if (ringing === mine) rung(); });
  };
  go();
}
function hushEffect() {
  if (ringing === null) return;
  clearTimeout(ringing); ringing = null;
  const { el } = chime!;
  el.onended = el.onerror = null;
  if (!el.ended) el.pause();
}
function rung() {
  hushEffect();
  const s = queued, go = next;
  queued = null;
  if (s) return ring(s);
  next = null; go?.();
}
function silenceEffects() { queued = null; hushEffect(); }
/** Speech is over, at its end or cut short. */
function spoken(whole: boolean) {
  speaking = false;
  const s = queued;
  queued = null;
  if (s && performance.now() - askedAt < (whole ? LATE : FRESH)) ring(s);
}

/* ───────── Files ───────── */
let manifest: Promise<AudioManifest> | null = null;
const ready = new Map<string, Sound>(), pending = new Map<string, Promise<Sound>>();
let readyBytes = 0;

async function get(url: string, cache?: RequestCache): Promise<Response> {
  const r = await fetch(url, cache && { cache }).catch(() => null);
  if (!r?.ok) throw new SoundError(MISSING);
  return r;
}
const readManifest = () => (manifest ??= within(get(baseUrl("audio-manifest.json")).then((r) => r.json() as Promise<AudioManifest>), LOAD_MS, MISSING).catch((e) => { manifest = null; throw e instanceof SoundError ? e : new SoundError(MISSING); }));
/** Opens a whole file at once, away from the live sound path, so damage shows before anything is played. */
const decode = (bytes: ArrayBuffer, rate: number): Promise<AudioBuffer> => new OfflineAudioContext(1, 1, rate).decodeAudioData(bytes).catch(() => { throw new SoundError(DAMAGED); });
const packed = (b: AudioBuffer): Sound => wav(b.getChannelData(0), b.sampleRate);
const open = async (bytes: ArrayBuffer, rate: number): Promise<Sound> => packed(await decode(bytes, rate));
const gone = () => { if (typeof window !== "undefined") window.dispatchEvent(new Event("mimi:discarded")); };
/** Removes a damaged file from the offline store. Another version's store may hold a good copy, so only the same bytes go. */
async function discard(url: string, bad: ArrayBuffer, spare: () => boolean) {
  if (typeof caches === "undefined") return;
  const x = new Uint8Array(bad);
  for (const name of await caches.keys()) {
    if (!name.startsWith("mimi-")) continue;
    const cache = await caches.open(name), hit = await cache.match(url);
    const y = hit && new Uint8Array(await hit.arrayBuffer());
    // From this moment a file is missing, so "Ready offline" is taken back now and not when the new copy has arrived.
    if (y && y.length === x.length && y.every((v, i) => v === x[i]) && !spare() && await cache.delete(url)) gone();
  }
}
/** When each file last opened well. */
const opened = new Map<string, number>();
/** A file that cannot be opened is thrown away and fetched once more. The service worker checks what arrives against its list. */
async function clip(url: string, late: () => boolean): Promise<Sound> {
  const from = performance.now(), bytes = await (await get(url)).arrayBuffer();
  // Opening empties the buffer, so it gets a copy. The second try is for a phone that was only short of memory: offline, a good file would be lost.
  for (let n = 0; n < 2; n++) try { const s = await open(bytes.slice(0), FULL_RATE); opened.set(url, performance.now()); return s; } catch { /* damaged */ }
  // Nobody waits for it any more, and a newer request has opened the same file since: it is good.
  const spare = () => late() && (opened.get(url) ?? -1) > from;
  await discard(url, bytes, spare).catch(() => {});
  if (spare()) throw new SoundError(DAMAGED);
  return open(await (await get(url, "reload")).arrayBuffer(), FULL_RATE);
}

function remember(id: string, s: Sound) {
  ready.set(id, s); readyBytes += s.bytes;
  for (const [old, x] of ready) {
    if (readyBytes <= MAX_READY || old === id) break;
    if (current?.sounding === x) continue;
    ready.delete(old); readyBytes -= x.bytes; URL.revokeObjectURL(x.url);
  }
}
function load(id: string): Promise<Sound> {
  const have = ready.get(id);
  if (have) { ready.delete(id); ready.set(id, have); return Promise.resolve(have); }
  let job = pending.get(id);
  if (!job) {
    let late = false;
    const work = (async () => {
      const item = (await readManifest()).items[id];
      if (!item) throw new SoundError(MISSING);
      return clip(baseUrl(item.file), () => late);
    })();
    // What comes after the deadline is let go again. Being slow is no damage: only a file that cannot be opened is thrown away.
    job = within(work, LOAD_MS, SLOW_LOAD).then((s) => { remember(id, s); return s; }, (e) => { late = true; work.then((s) => URL.revokeObjectURL(s.url), () => {}); throw e; }).finally(() => pending.delete(id));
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

/** iOS refused to start a word by itself. Until one does start by itself again, a word that a tap asks for starts inside that tap, without any preparation. */
let refused = false;
/** The phone paused the word before this one and has not told us yet. */
let strayPause = false;
/** Plays one sound to its end and watches that it really moves. A sound that was interrupted starts again from its beginning: half a word teaches nothing. */
function sound(run: Run, id: string, s: Sound, rate: number, broken = DAMAGED, began = () => {}): Promise<Result> {
  return new Promise((done) => {
    const { el } = speech!;
    let last = 0, stuck = 0, starts = 0, by = 0, since = 0, announced = false, waiting = true, loaded = false, over = false;
    /** The phone paused it in the middle. */
    let cut = false, /** It said so. */ told = false;
    /** It has sounded, at least in part. */
    let moved = false;
    /** The silent player was asked for once more. */
    let asked = false, /** This start goes without it. */ alone = false;
    let soon: ReturnType<typeof setTimeout> | undefined;
    const hidden = () => document.visibilityState === "hidden";
    /** `complete`: only the silence at its end was missing. */
    const drop = (complete = false) => {
      if (over) return;
      over = true; clearInterval(timer); clearTimeout(soon); el.oncanplaythrough = el.onpause = el.onended = el.onerror = null;
      const atEnd = !waiting && el.ended, whole = atEnd || complete;
      strayPause = !waiting && !atEnd && !told && el.paused;
      if (!atEnd) el.pause();
      run.silence = run.again = () => {}; run.sounding = null;
      if (next === afterRing) next = null;
      if (speaking) spoken(whole);
    };
    const end = (r: "ended" | "stopped") => { drop(r === "ended"); done(r); }, bad = (error: string) => { drop(); done(fail(run, id, error)); };
    const sounds = () => {
      if (over || waiting) return;
      if (by) refused = false;
      if (alone) { alone = false; stalls++; stalledAt = performance.now(); }
      if (!announced) { announced = true; began(); } else if (snap.state !== "playing") emit({ state: "playing", id });
    };
    /** Nothing sounds yet although the screen may still say so. */
    const lateNews = () => { if (performance.now() > since + 500 && snap.state === "playing") emit({ state: "loading", id }); };
    const go = () => {
      if (hidden()) return; // `again` prepares it once more
      waiting = false; speaking = true; starts++; since = performance.now();
      quietly(el, () => { refused = true; speech!.open = false; if (!over && !waiting) bad(PAUSED); }, sounds);
    };
    /** Starts once the player holds the whole sound and the phone's sound is on, or when that takes too long. */
    const tryGo = () => {
      clearTimeout(soon);
      if (over || !waiting || next === afterRing || hidden()) return;
      const now = performance.now(), on = isOn();
      if (now < by + (cameOn === Infinity && !starts ? SLOW_START_MS : 0) && !((loaded || el.readyState >= 4) && on)) {
        if (!on && !awake() && !asked) { asked = true; keepOn(); }
        lateNews();
        soon = setTimeout(tryGo, 20);
        return;
      }
      if (ringing !== null) { next = afterRing; return; }
      if (on) { if (!givenUp()) stalls = 0; } else if (base) { alone = true; strip(base.el); }
      go();
    };
    /** An effect may have taken a while, so everything is looked at again. */
    const afterRing = () => { asked = false; lookAfresh(); by = performance.now() + HANDOVER_MS; tryGo(); };
    const prepare = () => {
      waiting = true; loaded = cut = told = asked = alone = false; last = 0; since = performance.now();
      if (hidden()) return; // no player gets a sound behind a locked screen
      keepOn(); lookAfresh();
      by = refused && isTap() ? 0 : since + HANDOVER_MS;
      el.src = s.url; el.defaultPlaybackRate = el.playbackRate = rate;
      if (by) tryGo(); else if (ringing !== null) next = afterRing; else go();
    };
    const repeat = () => { stuck = 0; if (starts < (moved ? TRIES : 2)) prepare(); else { dead = true; bad(PAUSED); } };
    const finished = () => { if (cut) repeat(); else end("ended"); };
    const timer = setInterval(() => {
      if (waiting || hidden()) return;
      if (el.ended) return finished(); // the event was lost
      if (cut && !el.paused) return repeat(); // the phone went on by itself, from the middle
      if (el.currentTime !== last) { last = el.currentTime; stuck = 0; moved = true; if (!cut) sounds(); return; }
      // Whatever the phone said: nothing moves, so nothing sounds.
      if (++stuck > 1) lateNews();
      if (stuck < (last ? STUCK : SLOW)) return;
      // Only the silence at its end is missing.
      if (s.seconds && last >= s.seconds - TAIL) end("ended"); else repeat();
    }, POLL_MS);
    run.sounding = s; run.silence = () => end("stopped");
    run.again = () => { stuck = starts = 0; if (waiting ? next !== afterRing : el.paused && !el.ended) prepare(); };
    // The event can come late, when the phone already plays on. Right after a start it can still belong to what the player held before.
    el.onpause = () => {
      if (strayPause && !el.paused) { strayPause = false; return; }
      if (!waiting) told = true;
      if (!waiting && !el.ended && el.currentTime < s.seconds - TAIL && (el.paused || performance.now() - since > 100)) cut = true;
    };
    el.onended = () => { if (!waiting && !hidden()) finished(); }; el.onerror = () => bad(broken);
    el.oncanplaythrough = () => { loaded = true; tryGo(); };
    prepare();
  });
}

/** `quiet` skips the loading state between the lines of a list when the next line is ready. */
async function one(run: Run, id: string, get: () => Promise<Sound>, rate: number, quiet = false, onStart?: () => void): Promise<Result> {
  if (!quiet || !ready.has(id)) emit({ state: "loading", id });
  wake();
  let s: Sound;
  try { s = await get(); } catch (e) { return fail(run, id, e instanceof SoundError ? e.message : DAMAGED); }
  if (!run.live) return "stopped";
  return sound(run, id, s, rate, DAMAGED, () => { emit({ state: "playing", id }); onStart?.(); });
}

/** Resolves as "stopped" as soon as the run is replaced, whatever it was waiting for. */
async function settle(run: Run, work: Promise<Result>): Promise<Result> {
  const r = await Promise.race([work, run.ended]);
  if (r === "ended" && current === run) { current = null; run.live = false; emit({ state: "idle", id: null }); }
  return r;
}

export const audio: AudioEngine = {
  async unlock() { byHand = true; queueMicrotask(() => { byHand = false; }); wake(); },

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
      wake();
      // A recording that cannot be opened in one piece may still play as it is. The deadline stands before it gets an address, so nothing late stays in memory.
      const s = await within(blob.arrayBuffer().then((b) => decode(b, FULL_RATE)), LOAD_MS, DAMAGED).then(packed).catch((): Sound => ({ url: URL.createObjectURL(blob), seconds: 0, bytes: 0 }));
      const free = () => { if (speech?.el.src === s.url) strip(speech.el); URL.revokeObjectURL(s.url); };
      if (!run.live) { free(); return "stopped"; }
      return sound(run, id, s, 1, "Your recording could not be played. Record it again.", () => emit({ state: "playing", id })).finally(free);
    })());
  },

  effect(name, step = 0) {
    // Decoration only, and never in the way of an answer.
    try {
      const n = name === "right" ? Math.min(step, CLIMB.length - 1) : 0, key = name + n;
      let s = struck.get(key);
      if (!s) struck.set(key, (s = wav(strike(EFFECTS[name](n)), FULL_RATE, 0.01, 0)));
      if (document.visibilityState === "hidden") return;
      wake();
      if (!chime!.open) return;
      askedAt = performance.now();
      if (speaking || ringing !== null) queued = s; else ring(s);
    } catch { /* left out */ }
  },

  rest() { finish(); silenceEffects(); rest(); },

  stop() { finish(); if (snap.state !== "idle") emit({ state: "idle", id: null }); },

  async preload(ids) {
    setTimeout(hum);
    let all = true;
    for (const id of ids) await load(id).catch(() => { all = false; });
    return all;
  },

  beat: () => (awake() ? base!.el.currentTime : -1),

  subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  snapshot: () => snap,
};
