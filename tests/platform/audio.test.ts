import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AudioEngine, AudioSnapshot } from "../../src/platform/audio.contract.ts";

/** A stand-in for the iPhone's media player, with the ways it is known to misbehave. */
const phone = { tap: true, /** A call or another app has the sound: starts never answer. */ blocked: false, /** iOS at its strictest: every start needs a tap of its own. */ strict: false, noManifest: false, /** Seconds before a sound begins to move. */ slowStart: 0, slowLoad: false, refuses: false, session: { type: "auto" }, players: [] as FakeAudio[], fetches: [] as string[], offline: false, seconds: 1, live: 0, revoked: [] as string[], started: [] as { player: number; url: string; at: number; rate: number }[] };
/** Seconds of sound behind each blob address, read from the WAV header. */
const blobs = new Map<string, { seconds: number }>();
class FakeAudio extends EventTarget {
  #src = ""; #t = 0; #from = 0; #timer: ReturnType<typeof setTimeout> | undefined; paused = true; ended = false; frozen = false; opened = false; playbackRate = 1; defaultPlaybackRate = 1;
  loop = false; oncanplaythrough: null | (() => void) = null; onpause: null | (() => void) = null; onended: null | (() => void) = null; onerror: null | (() => void) = null; index: number;
  constructor() { super(); this.index = phone.players.push(this) - 1; }
  get src() { return this.#src; }
  set src(u: string) { this.pause(); this.#src = u; this.#t = 0; this.ended = false; this.frozen = false; queueMicrotask(() => (blobs.has(u) ? phone.slowLoad || this.oncanplaythrough?.() : this.onerror?.())); }
  /** Slow loading never says that it is done, neither by event nor here. */
  get readyState() { return phone.slowLoad ? 1 : 4; }
  removeAttribute() { this.pause(); this.#src = ""; }
  load() {}
  get currentTime() { this.#move(); return this.#t; }
  set currentTime(t: number) { this.#t = t; this.#from = Date.now(); }
  get #length() { return blobs.get(this.#src)?.seconds ?? 0; }
  #move() { const n = Date.now(); if (n < this.#from) return; if (!this.paused && !this.frozen) { const to = this.#t + (n - this.#from) / 1000 * this.playbackRate; this.#t = this.loop ? to % this.#length : Math.min(this.#length, to); } this.#from = n; }
  freeze() { this.#move(); this.frozen = true; clearTimeout(this.#timer); }
  /** What a call or the lock button does. */
  pause() { this.#move(); if (!this.paused) queueMicrotask(() => this.onpause?.()); this.paused = true; clearTimeout(this.#timer); }
  play() {
    if (phone.refuses || (!phone.tap && (phone.strict || !this.opened))) return Promise.reject(Object.assign(new Error("no"), { name: "NotAllowedError" }));
    if (phone.tap) this.opened = true;
    if (phone.blocked) return new Promise<void>(() => {});
    this.#move(); this.paused = false; this.#from = Date.now() + (this.loop ? 0 : phone.slowStart * 1000);
    if (this.#length > 0.15) phone.started.push({ player: this.index, url: this.#src, at: this.#t, rate: this.playbackRate });
    if (!this.frozen && !this.loop) this.#timer = setTimeout(() => { this.#move(); this.paused = true; this.ended = true; this.onended?.(); }, (this.#length - this.#t) / this.playbackRate * 1000 + phone.slowStart * 1000);
    return Promise.resolve();
  }
}
/** The clips are opened as one second of speech, with 0.2 s of silence before and 0.15 s after. The first one also waits for the phone's sound to come on. */
const WORD = 1600, COLD = 150;
const speech = () => phone.started.filter((s) => s.player === 0), chimes = () => phone.started.filter((s) => s.player === 1), base = () => phone.players[2]!;

/** The offline store. A file whose text is "bad" cannot be opened. */
const store = new Map<string, string>();
let damaged = new Set<string>();
let audio: AudioEngine, seen: AudioSnapshot[];
const page = () => Object.assign(new EventTarget(), { baseURI: "https://mimi.test/app/", visibilityState: "visible" });
let doc = page();
const ids = ["word/1/f1", "word/2/f2", "word/3/f1"];
beforeEach(async () => {
  Object.assign(phone, { tap: true, blocked: false, strict: false, noManifest: false, slowStart: 0, slowLoad: false, refuses: false, session: { type: "auto" }, players: [], fetches: [], offline: false, seconds: 1, live: 0, revoked: [], started: [] });
  blobs.clear();
  doc = page();
  vi.useFakeTimers();
  vi.stubGlobal("document", doc);
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("navigator", { audioSession: phone.session, get userActivation() { return { isActive: phone.tap }; } });
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("AudioContext", class { constructor() { phone.live++; } });
  let n = 0;
  vi.spyOn(URL, "createObjectURL").mockImplementation((b) => { const url = `blob:${n++}`; blobs.set(url, { seconds: (b as Blob).type === "audio/wav" ? ((b as Blob).size - 44) / 2 / 48_000 : 0.3 }); return url; });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation((u) => { phone.revoked.push(u); });
  vi.stubGlobal("OfflineAudioContext", class { decodeAudioData = async (b: ArrayBuffer) => { if (!b.byteLength || new TextDecoder().decode(b) === "bad") throw new Error("bad"); return { sampleRate: 48_000, getChannelData: () => new Float32Array(phone.seconds * 48_000) }; }; });
  store.clear(); damaged = new Set();
  vi.stubGlobal("caches", { keys: async () => ["mimi-old", "other"], open: async (name: string) => ({ match: async (u: string) => (name === "mimi-old" && store.has(u) ? new Response(store.get(u)) : undefined), delete: async (u: string) => store.delete(u) }) });
  vi.stubGlobal("fetch", async (url: string) => {
    phone.fetches.push(url);
    // What the service worker does: the stored copy first, and otherwise the site.
    if (store.has(url)) return new Response(store.get(url));
    if (phone.noManifest && url.endsWith("json")) return new Promise(() => {});
    if (phone.offline) throw new TypeError("offline");
    if (url.endsWith("audio-manifest.json")) return Response.json({ engine: "x", items: { ...Object.fromEntries(ids.map((id, i) => [id, { file: `a/${i}.mp3` }])), broken: { file: "a/broken.mp3" } } });
    return new Response(url.includes("broken") ? "" : damaged.has(url) ? "bad" : "bytes");
  });
  vi.resetModules();
  ({ audio } = await import("../../src/platform/audio.ts"));
  seen = [];
  audio.subscribe((s) => seen.push(s));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const outcome = <T>(p: Promise<T>) => { const o: { r?: T } = {}; void p.then((r) => { o.r = r; }); return o; };

describe("playing", () => {
  it("fetches the file from our own site, plays it to the end and asks for the playback session", async () => {
    const o = outcome(audio.play(ids[0]));
    await wait(WORD);
    expect(o.r).toBe("ended");
    expect(phone.fetches).toEqual(["https://mimi.test/app/audio-manifest.json", "https://mimi.test/app/a/0.mp3"]);
    expect(seen.map((s) => s.state)).toEqual(["loading", "playing", "idle"]);
    expect(phone.session.type).toBe("playback");
    void audio.play(ids[0]); await wait(WORD);
    expect(phone.fetches).toHaveLength(2);
  });

  it("plays at a slower speed", async () => {
    const o = outcome(audio.play(ids[0], { rate: 0.75 }));
    await wait(1800); expect(o.r).toBeUndefined();
    await wait(300); expect(o.r).toBe("ended");
    expect(speech()).toMatchObject([{ at: 0, rate: 0.75 }]);
  });

  it("resolves the old sound as stopped when a new one starts, and on stop, even while loading", async () => {
    const a = outcome(audio.play(ids[0])), b = outcome(audio.play(ids[1]));
    await wait(0); expect(a.r).toBe("stopped");
    await wait(500);
    expect(audio.snapshot()).toEqual({ state: "playing", id: ids[1] });
    audio.stop(); await wait(0);
    expect(b.r).toBe("stopped");
    expect(audio.snapshot()).toEqual({ state: "idle", id: null });
    await wait(3000);
    expect(speech()).toHaveLength(1);
  });

  it("keeps an error on screen until a retry works", async () => {
    phone.offline = true;
    const a = outcome(audio.play(ids[0]));
    await wait(5000);
    expect(a.r).toBe("error");
    expect(audio.snapshot()).toMatchObject({ state: "error", id: ids[0], error: expect.stringMatching(/try again/) });
    phone.offline = false;
    const b = outcome(audio.play(ids[0]));
    await wait(WORD); expect(b.r).toBe("ended");
  });

  it("reports an unknown id and a damaged file as errors that do not name the word", async () => {
    for (const id of ["word/99/f1", "broken"]) {
      const o = outcome(audio.play(id)); await wait(100);
      expect(o.r).toBe("error");
      expect(audio.snapshot().error).not.toContain(id);
    }
  });

  it("throws a damaged stored file away and fetches it once more", async () => {
    const url = "https://mimi.test/app/a/0.mp3";
    store.set(url, "bad");
    const o = outcome(audio.play(ids[0])); await wait(WORD);
    expect(o.r).toBe("ended"); expect(store.has(url)).toBe(false);
    expect(phone.fetches.filter((f) => f === url)).toHaveLength(2);
  });

  it("takes readiness back before the new copy arrives", async () => {
    const url = "https://mimi.test/app/a/0.mp3", order: string[] = []; store.set(url, "bad");
    vi.stubGlobal("window", { dispatchEvent: (e: Event) => { order.push(e.type, store.has(url) ? "still there" : "gone", String(phone.fetches.filter((f) => f === url).length)); } });
    const o = outcome(audio.play(ids[0]!)); await wait(3000);
    expect(o.r).toBe("ended"); expect(order).toEqual(["mimi:discarded", "gone", "1"]);
  });
  it("reports an error when the second copy is damaged too, or cannot be fetched, and works later", async () => {
    const url = "https://mimi.test/app/a/0.mp3";
    store.set(url, "bad"); damaged.add(url);
    const a = outcome(audio.play(ids[0])); await wait(100);
    expect(a.r).toBe("error"); expect(phone.fetches.filter((f) => f === url)).toHaveLength(2);
    damaged.clear();
    const b = outcome(audio.play(ids[0])); await wait(WORD); expect(b.r).toBe("ended");
  });

  it("drops the oldest decoded sounds when they take too much memory", async () => {
    phone.seconds = 100; // 9.6 MB each
    for (const id of [...ids, ids[2], ids[0]]) { audio.preload([id]); await wait(0); }
    expect(phone.fetches.slice(1).map((f) => f.slice(-5))).toEqual(["0.mp3", "1.mp3", "2.mp3", "0.mp3"].map((x) => x.padStart(5, "/")));
    expect(phone.revoked).toHaveLength(2);
  });

  it("plays a hundred words through one ordinary player, each from its start, and never opens a live sound path", async () => {
    for (let i = 0; i < 100; i++) {
      const o = outcome(audio.play(ids[i % 3])); await wait(WORD); expect(o.r).toBe("ended");
      audio.effect(i % 2 ? "right" : "wrong", i); await wait(WORD);
    }
    expect(phone.live).toBe(0); expect(phone.players).toHaveLength(3);
    expect(speech()).toHaveLength(100); expect(new Set(speech().map((s) => s.url)).size).toBe(3); expect(speech().every((s) => s.at === 0 && s.rate === 1)).toBe(true);
    expect(phone.revoked).toEqual([]);
  });
});

describe("lists", () => {
  it("plays in order with pauses, and stops inside a pause", async () => {
    const at: number[] = [], t0 = Date.now(), items: number[] = [];
    const a = outcome(audio.playAll(ids, { gapMs: 500, onItem: (i) => { items.push(i); at.push(Math.round((Date.now() - t0) / 100)); } }));
    await wait(5500);
    expect(a.r).toBe("ended"); expect(items).toEqual([0, 1, 2]); expect(at).toEqual([2, 20, 39]);
    expect(seen.map((s) => s.state)).toEqual(["loading", "playing", "playing", "playing", "idle"]);
    phone.started.length = 0;
    const b = outcome(audio.playAll(ids, { gapMs: 500 }));
    await wait(WORD); audio.stop(); await wait(3000);
    expect(b.r).toBe("stopped"); expect(speech()).toHaveLength(1);
  });
});

describe("after the phone interrupts", () => {
  const at = () => speech().map((s) => Math.round(s.at * 100));
  it("stops behind a locked screen and starts the word again from its beginning, without a tap", async () => {
    const o = outcome(audio.play(ids[0]));
    await wait(500);
    doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange"));
    await wait(20_000); expect(o.r).toBeUndefined();
    doc.visibilityState = "visible"; phone.tap = false; doc.dispatchEvent(new Event("visibilitychange"));
    await wait(COLD - 20); expect(base().paused).toBe(false); expect(speech()).toHaveLength(1); // first the phone's sound, then the word
    await wait(1300); expect(o.r).toBeUndefined();
    await wait(300); expect(o.r).toBe("ended");
    expect(at()).toEqual([0, 0]);
  });
  it("starts again by itself when something else paused it, and brings the phone's sound back first", async () => {
    const o = outcome(audio.play(ids[0]));
    await wait(500); phone.tap = false; phone.players[0]!.pause(); base().pause();
    await wait(1000); expect(base().paused).toBe(false);
    await wait(2000); expect(o.r).toBe("ended"); expect(at()).toEqual([0, 0]);
  });
  it("does not count a word that the phone paused for a moment and went on with from the middle", async () => {
    const o = outcome(audio.play(ids[0])); await wait(500); phone.players[0]!.pause(); base().pause();
    await wait(370); void phone.players[0]!.play(); await wait(1100); expect(o.r).toBeUndefined();
    await wait(WORD); expect(o.r).toBe("ended"); expect(at()[0]).toBe(0); expect(at().at(-1)).toBe(0); expect(base().paused).toBe(false);
  });
  it("notices such a pause also when its event comes late", async () => {
    const o = outcome(audio.play(ids[0])); await wait(500); const p = phone.players[0]!, tell = p.onpause!; p.onpause = null;
    p.pause(); await wait(120); void p.play(); await wait(20); p.onpause = tell; tell(); await wait(1150); expect(o.r).toBeUndefined(); await wait(WORD); expect(o.r).toBe("ended"); expect(at().at(-1)).toBe(0);
  });
  it("brings the phone's sound back when Mimi was hidden while a word loaded", async () => {
    void audio.play(ids[0]); await wait(WORD); phone.slowLoad = true; const o = outcome(audio.play(ids[1])); await wait(200);
    doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange")); await wait(500);
    doc.visibilityState = "visible"; phone.slowLoad = false; doc.dispatchEvent(new Event("visibilitychange")); await wait(WORD);
    expect(o.r).toBe("ended"); expect(base().paused).toBe(false); expect(speech()).toHaveLength(2);
  });
  it("starts the word inside the tap after a refusal, for a phone that wants a tap for every start", async () => {
    void audio.unlock(); phone.strict = true; phone.tap = false;
    const o = outcome(audio.play(ids[0])); await wait(3000); expect(o.r).toBe("error");
    phone.tap = true; const b = outcome(audio.play(ids[0])); for (let i = 0; i < 30; i++) await Promise.resolve(); expect(speech()).toHaveLength(1);
    phone.tap = false; await wait(WORD); expect(b.r).toBe("ended");
  });
  it("says again that it plays when an interrupted word has started once more", async () => {
    void audio.play(ids[0]); await wait(500); phone.slowLoad = true; phone.players[0]!.pause(); await wait(1450); expect(audio.snapshot().state).toBe("loading");
    await wait(600); expect(audio.snapshot().state).toBe("playing"); expect(speech()).toHaveLength(2);
  });
  it("does not say that a line plays while nothing sounds", async () => {
    void audio.preload(ids); const items: number[] = []; void audio.playAll([ids[0], ids[1]], { onItem: (i) => items.push(i) }); await wait(1200); phone.blocked = true; await wait(1300);
    expect(audio.snapshot()).toEqual({ state: "loading", id: ids[1] }); expect(items).toEqual([0]);
  });
  it("does not blame the next word for a pause that belongs to the last one", async () => {
    void audio.play(ids[0]); await wait(500); const p = phone.players[0]!, tell = p.onpause; p.onpause = null; p.pause(); await wait(20); p.onpause = tell;
    const o = outcome(audio.play(ids[1])); await wait(260); p.onpause!(); await wait(WORD - 260); expect(o.r).toBe("ended"); expect(speech()).toHaveLength(2);
  });
  it("rings the verdict after a word that was paused in the silence at its end, and still notices a pause in the next one", async () => {
    const o = outcome(audio.play(ids[0])); await wait(COLD + 1300); audio.effect("right"); await wait(20); phone.players[0]!.pause(); await wait(1100);
    expect(o.r).toBe("ended"); expect(chimes()).toHaveLength(1); await wait(800);
    const n = speech().length, b = outcome(audio.play(ids[1])); await wait(500); const p = phone.players[0]!, tell = p.onpause!; p.onpause = null;
    p.pause(); await wait(120); void p.play(); await wait(20); p.onpause = tell; tell(); await wait(2 * WORD); expect(b.r).toBe("ended"); expect(speech()).toHaveLength(n + 3);
  });
  it("says that it loads when the phone claims to play and stands still", async () => {
    void audio.play(ids[0]); await wait(COLD + 100); expect(audio.snapshot().state).toBe("playing"); phone.players[0]!.freeze(); await wait(740); expect(audio.snapshot().state).toBe("loading");
    await wait(600); expect(audio.snapshot().state).toBe("playing");
  });
  it("counts a word that was paused in the silence at its end", async () => {
    const o = outcome(audio.play(ids[0])); await wait(COLD + 1300); phone.players[0]!.pause(); await wait(1100); expect(o.r).toBe("ended"); expect(speech()).toHaveLength(1);
  });
  it("hands the sound over again when nothing moves", async () => {
    const o = outcome(audio.play(ids[0]));
    await wait(500); phone.players[0]!.freeze();
    await wait(WORD); expect(o.r).toBeUndefined();
    await wait(1500); expect(o.r).toBe("ended"); expect(at()).toEqual([0, 0]);
  });
  it.each([0.8, 1.3, 1.6])("waits for headphones that need %s s to wake", async (s) => {
    phone.slowStart = s; const o = outcome(audio.play(ids[0])); await wait(WORD + s * 1000 + 100); expect(o.r).toBe("ended"); expect(speech()).toHaveLength(1);
  });
  it("leaves nothing in any player when the phone locks during a word or a chime", async () => {
    const o = outcome(audio.play(ids[0])); await wait(500);
    doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange")); expect(phone.players.map((p) => p.src)).toEqual(["", "", ""]);
    await wait(5000); expect(o.r).toBeUndefined(); doc.visibilityState = "visible"; doc.dispatchEvent(new Event("visibilitychange")); await wait(WORD); expect(o.r).toBe("ended");
    audio.effect("right"); const p = outcome(audio.play(ids[1])); await wait(100);
    doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange")); expect(phone.players.map((p) => p.src)).toEqual(["", "", ""]);
    doc.visibilityState = "visible"; doc.dispatchEvent(new Event("visibilitychange")); await wait(WORD); expect(p.r).toBe("ended");
  });
  it("gives up with an error when nothing helps, and the next tap makes a new player", async () => {
    const o = outcome(audio.play(ids[0]));
    for (let i = 0; i < 60 && !o.r; i++) { await wait(100); if (!phone.players[0]!.paused) phone.players[0]!.freeze(); }
    expect(o.r).toBe("error"); expect(audio.snapshot().state).toBe("error"); expect(speech()).toHaveLength(3);
    const b = outcome(audio.play(ids[0]));
    await wait(WORD); expect(b.r).toBe("ended"); expect(phone.players).toHaveLength(4);
  });
  it("says so at once when the phone takes back its permission, and the next tap plays", async () => {
    void audio.play(ids[0]); await wait(WORD); phone.tap = false; for (const p of phone.players) p.opened = false;
    const o = outcome(audio.play(ids[1])); await wait(300); expect(o.r).toBe("error");
    phone.tap = true; const b = outcome(audio.play(ids[1])); await wait(WORD); expect(b.r).toBe("ended"); expect(speech()).toHaveLength(2);
    phone.tap = false; phone.players[1]!.opened = false; audio.effect("right"); await wait(300); expect(chimes()).toHaveLength(0);
    phone.tap = true; audio.effect("right"); await wait(300); expect(chimes()).toHaveLength(1);
  });
  it("says that it plays only when it does", async () => {
    phone.slowLoad = true; void audio.play(ids[0]); await wait(500); expect(audio.snapshot().state).toBe("loading");
    phone.players[0]!.oncanplaythrough!(); await wait(0); expect(audio.snapshot().state).toBe("playing");
  });

  it("reports an error, not silence, when a sound is asked for without a tap and the phone refuses", async () => {
    phone.tap = false;
    const o = outcome(audio.play(ids[0]));
    await wait(3000); expect(o.r).toBe("error");
  });

  it("needs only one tap: later sounds start by themselves", async () => {
    void audio.unlock(); await wait(300); phone.tap = false;
    const o = outcome(audio.play(ids[0])); await wait(WORD); expect(o.r).toBe("ended");
  });

  it("keeps no sound in an idle player behind a locked screen", async () => {
    void audio.play(ids[0]); await wait(WORD); expect(phone.players[0]!.src).not.toBe("");
    doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange"));
    expect(phone.players.map((p) => p.src)).toEqual(["", "", ""]); expect(base().paused).toBe(true);
    doc.visibilityState = "visible"; phone.tap = false; doc.dispatchEvent(new Event("visibilitychange"));
    const o = outcome(audio.play(ids[1])); await wait(WORD); expect(o.r).toBe("ended");
  });
});

describe("keeping the phone's sound on", () => {
  it("runs a faint sound under the words, so nothing is switched on and off between them", async () => {
    const o = outcome(audio.play(ids[0]));
    await wait(COLD - 10); expect(base().paused).toBe(false); expect(base().loop).toBe(true); expect(speech()).toHaveLength(0);
    await wait(20); expect(speech()).toHaveLength(1);
    await wait(WORD); expect(o.r).toBe("ended"); expect(base().paused).toBe(false);
    void audio.play(ids[1]); await wait(25); expect(speech()).toHaveLength(2); // hardly any wait while the sound is on
    expect(blobs.get(base().src)!.seconds).toBeGreaterThan(45); // starting over could disturb a word
  });
  it("lets it go after a quiet while, behind a locked screen and before the microphone opens", async () => {
    void audio.play(ids[0]); await wait(40_000); expect(base().paused).toBe(false);
    await wait(10_000); expect(base().paused).toBe(true);
    void audio.play(ids[1]); await wait(100); expect(base().paused).toBe(false);
    audio.rest(); expect(base().paused).toBe(true); expect(audio.snapshot().state).not.toBe("error"); await wait(WORD); expect(speech()).toHaveLength(1);
    void audio.play(ids[1]); await wait(100); doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange")); expect(base().paused).toBe(true);
    await wait(60_000); expect(base().paused).toBe(true);
  });
  it("does not start a word before the player holds all of it, and does not wait for ever", async () => {
    void audio.play(ids[0]); await wait(WORD); phone.slowLoad = true;
    const o = outcome(audio.play(ids[1])); await wait(300); expect(speech()).toHaveLength(1);
    phone.players[0]!.oncanplaythrough?.(); await wait(0); expect(speech()).toHaveLength(2); await wait(WORD); expect(o.r).toBe("ended");
    void audio.play(ids[2]); await wait(950); expect(speech()).toHaveLength(2); await wait(100); expect(speech()).toHaveLength(3);
  });
  it("starts the silent player again when it stopped or no longer moves", async () => {
    void audio.play(ids[0]); await wait(WORD + 1000); base().pause();
    void audio.play(ids[1]); await wait(COLD - 10); expect(base().paused).toBe(false); expect(speech()).toHaveLength(1); await wait(WORD); expect(speech()).toHaveLength(2);
    void audio.play(ids[0]); await wait(WORD); base().freeze();
    for (let i = 0; i < 2; i++) { void audio.play(ids[1]); await wait(WORD); }
    expect(phone.players).toHaveLength(3); const from = base().currentTime; await wait(500); expect(base().currentTime).toBeGreaterThan(from);
  });
  /** Holds the silent players still for a while. */
  const still = async (ms: number) => { for (let k = 0; k < ms / 10; k++) { for (const p of phone.players.filter((p) => p.loop)) p.freeze(); await wait(10); } };
  it("notices before the next word that it stands still, and brings it back for the one after", async () => {
    void audio.play(ids[0]); await wait(200); base().freeze(); await wait(WORD);
    void audio.play(ids[1]); await wait(900); expect(speech()).toHaveLength(1); await wait(200); expect(speech()).toHaveLength(2); expect(audio.beat()).toBe(-1);
    await wait(WORD); void audio.play(ids[0]); await wait(COLD + 60); expect(speech()).toHaveLength(3); expect(audio.beat()).toBeGreaterThan(0);
  });
  it("does not trust a silent player that has just stopped moving", async () => {
    void audio.play(ids[0]); await wait(100); base().freeze(); await wait(300); expect(speech()).toHaveLength(0); await wait(700); expect(speech()).toHaveLength(1);
  });
  it("goes on without it after four words, and tries again after a minute or when Mimi comes back", async () => {
    void audio.play(ids[0]); await wait(WORD);
    for (let i = 0; i < 4; i++) { const o = outcome(audio.play(ids[i % 2])); await still(3000); expect(o.r).toBe("ended"); }
    const n = speech().length; void audio.play(ids[0]); await wait(30); expect(speech()).toHaveLength(n + 1); expect(audio.beat()).toBe(-1); await wait(WORD);
    await wait(60_000); void audio.play(ids[1]); await wait(500); expect(audio.beat()).toBeGreaterThan(0); await wait(WORD);
    for (let i = 0; i < 4; i++) { void audio.play(ids[i % 2]); await still(3000); }
    for (const v of ["hidden", "visible"]) { doc.visibilityState = v; doc.dispatchEvent(new Event("visibilitychange")); }
    void audio.play(ids[0]); await wait(500); expect(audio.beat()).toBeGreaterThan(0);
  });
  it("runs again after a time in which the phone gave no sound at all", async () => {
    void audio.play(ids[0]); await wait(WORD); phone.blocked = true; for (const p of phone.players) p.pause();
    for (let i = 0; i < 2; i++) { const o = outcome(audio.play(ids[1])); await wait(12_000); expect(o.r).toBe("error"); }
    phone.blocked = false; const o = outcome(audio.play(ids[1])); await wait(WORD + 200); expect(o.r).toBe("ended"); expect(audio.beat()).toBeGreaterThan(0);
  });
  it("looks again after a verdict that rang before the word", async () => {
    void audio.play(ids[0]); await wait(WORD); audio.effect("right", 0); const n = speech().length; void audio.play(ids[1]);
    await wait(300); base().pause(); await wait(WORD); expect(speech()).toHaveLength(n + 1); expect(base().paused).toBe(false);
  });
  it("replaces a silent player that stays stuck", async () => {
    void audio.play(ids[0]); await wait(WORD);
    for (let i = 0; i < 6; i++) { void audio.play(ids[i % 2]); base().freeze(); await wait(WORD); }
    expect(phone.players.length).toBeGreaterThan(3); expect(phone.players.at(-1)!.paused).toBe(false);
  });
  it("drops a word that is replaced while it waits", async () => {
    phone.slowLoad = true; void audio.play(ids[0]); await wait(100); audio.stop(); await wait(2000); expect(speech()).toHaveLength(0);
  });
});

it("never throws a good file away because the phone is slow to open it", async () => {
  await audio.preload([ids[2]]); const url = phone.fetches.at(-1)!.replace("2.mp3", "0.mp3"); store.set(url, "bytes");
  let slow = 16_000; vi.stubGlobal("OfflineAudioContext", class { decodeAudioData = () => new Promise((r) => setTimeout(() => r({ sampleRate: 48_000, getChannelData: () => new Float32Array(48_000) }), slow)); });
  const o = outcome(audio.play(ids[0])); await wait(15_500); expect(o.r).toBe("error"); expect(audio.snapshot().error).toMatch(/too long/);
  const gone = phone.revoked.length; await wait(30_000); expect(store.has(url)).toBe(true); expect(phone.revoked.length).toBe(gone + 1);
  slow = 0; phone.offline = true; const b = outcome(audio.play(ids[0])); await wait(WORD + 100); expect(b.r).toBe("ended");
});
it.each([[9000, 0], [7495, 2500]])("an old request deletes nothing that a newer one has opened (opening fails after %i ms, the store answers after %i ms)", async (slow, storeMs) => {
  await audio.preload([ids[2]]); const url = phone.fetches.at(-1)!.replace("2.mp3", "0.mp3"), Good = OfflineAudioContext, keys = caches.keys; let tries = 0; store.set(url, "bytes");
  caches.keys = async () => { await new Promise((ok) => setTimeout(ok, storeMs)); return keys(); };
  vi.stubGlobal("OfflineAudioContext", class { decodeAudioData = (b: ArrayBuffer) => (++tries > 2 ? new Good(1, 1, 48_000).decodeAudioData(b) : new Promise((_, no) => setTimeout(no, slow))); });
  const a = outcome(audio.play(ids[0])); await wait(15_100); expect(a.r).toBe("error");
  const b = outcome(audio.play(ids[0])); await wait(20_000); expect(b.r).toBe("ended"); expect(store.has(url)).toBe(true);
});
it.each([false, true])("replaces a damaged file on the second try although the phone opens files very slowly (opened well before: %s)", async (before) => {
  // So long that nothing stays in memory beside the newest sound.
  if (before) { phone.seconds = 300; await audio.preload([ids[0]]); await audio.preload([ids[1]]); phone.seconds = 1; }
  await audio.preload([ids[2]]); const url = phone.fetches.at(-1)!.replace("2.mp3", "0.mp3"), n = phone.fetches.length; store.set(url, "bad");
  const Good = OfflineAudioContext; vi.stubGlobal("OfflineAudioContext", class { decodeAudioData = async (b: ArrayBuffer) => { await new Promise((ok) => setTimeout(ok, 9000)); return new Good(1, 1, 48_000).decodeAudioData(b); }; });
  void audio.play(ids[0]); await wait(20_000); const b = outcome(audio.play(ids[0])); await wait(14_000); expect(b.r).toBe("ended"); expect(phone.fetches.length).toBeGreaterThan(n + 1);
});
it("asks for the list of sounds again after it got stuck", async () => {
  phone.noManifest = true; const o = outcome(audio.play(ids[0])); await wait(15_100); expect(o.r).toBe("error");
  phone.noManifest = false; const b = outcome(audio.play(ids[0])); await wait(WORD); expect(b.r).toBe("ended");
});

describe("recordings", () => {
  it("opens a recording like a clip, and plays one that cannot be opened as it is", async () => {
    const a = outcome(audio.playBlob(new Blob(["sound"]))); await wait(WORD); expect(a.r).toBe("ended");
    const b = outcome(audio.playBlob(new Blob([]), "mine")); await wait(20);
    expect(audio.snapshot()).toMatchObject({ state: "playing", id: "mine" });
    await wait(400); expect(b.r).toBe("ended"); expect(phone.revoked).toHaveLength(2);
  });
  it("lets go of a recording that took too long to open", async () => {
    vi.stubGlobal("OfflineAudioContext", class { decodeAudioData = () => new Promise((r) => setTimeout(() => r({ sampleRate: 48_000, getChannelData: () => new Float32Array(100) }), 17_500)); });
    const made = vi.mocked(URL.createObjectURL); void audio.playBlob(new Blob(["a"])); await wait(300); audio.stop(); const before = phone.revoked.length; await wait(15_000); const n = made.mock.calls.length; await wait(5000);
    expect(made.mock.calls.length).toBe(n); expect(phone.revoked.length).toBe(before + 1);
  });
  it("plays a recording as it is when reading it takes too long", async () => {
    const b = new Blob([]); b.arrayBuffer = () => new Promise(() => {}); const o = outcome(audio.playBlob(b)); await wait(16_000); expect(o.r).toBe("ended");
  });
  it("lets go of a recording however its playing ends", async () => {
    void audio.playBlob(new Blob(["a"])); await wait(50); audio.stop(); await wait(0); expect(phone.revoked).toHaveLength(1);
    void audio.playBlob(new Blob(["b"])); await wait(700); audio.stop(); await wait(0); expect(phone.revoked).toHaveLength(2);
    void audio.playBlob(new Blob(["c"])); await wait(700); void audio.playBlob(new Blob(["d"])); await wait(5000); expect(phone.revoked).toHaveLength(4);
  });
});

describe("sound effects", () => {
  it("forgets an effect that waited when Mimi was hidden", async () => {
    void audio.play(ids[0]); await wait(WORD); audio.effect("right", 0); await wait(400); audio.effect("wrong"); await wait(35);
    doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange")); await wait(20_000); expect(chimes()).toHaveLength(1);
    doc.visibilityState = "visible"; doc.dispatchEvent(new Event("visibilitychange")); audio.effect("right", 0); await wait(3000); expect(chimes()).toHaveLength(2);
  });
  it("gives the phone's sound time to come on before the first note, and a cancelled one stays silent", async () => {
    void audio.play(ids[0]); await wait(WORD); await wait(50_000); expect(base().paused).toBe(true);
    audio.effect("right", 0); await wait(COLD - 10); expect(base().paused).toBe(false); expect(chimes()).toHaveLength(0);
    await wait(20); expect(chimes()).toHaveLength(1);
    await wait(60_000); audio.effect("wrong"); await wait(50); audio.rest(); await wait(1000); expect(chimes()).toHaveLength(1);
  });
  it("rings before the next word, which waits for it", async () => {
    void audio.play(ids[0]); await wait(WORD);
    audio.effect("right", 0);
    expect(chimes()).toHaveLength(1);
    const o = outcome(audio.play(ids[1]));
    expect(speech()).toHaveLength(1);
    await wait(500); expect(speech()).toHaveLength(1); expect(phone.players[1]!.ended).toBe(false);
    await wait(50); expect(speech()).toHaveLength(2); expect(phone.players[1]!.ended).toBe(true);
    await wait(WORD); expect(o.r).toBe("ended");
  });
  it("waits for the end of the word that is playing", async () => {
    const o = outcome(audio.play(ids[0])); await wait(500);
    audio.effect("right", 0); await wait(950); expect(chimes()).toHaveLength(0); expect(o.r).toBeUndefined();
    await wait(100); expect(o.r).toBe("ended"); expect(chimes()).toHaveLength(1);
  });
  it("rings between a word that is cut short and the same word again", async () => {
    void audio.play(ids[0]); await wait(500);
    audio.effect("wrong"); const o = outcome(audio.play(ids[0]));
    await wait(0); expect(phone.players[0]!.paused).toBe(true); expect(chimes()).toHaveLength(1); expect(speech()).toHaveLength(1);
    await wait(700); expect(speech()).toHaveLength(2); expect(phone.players[1]!.ended).toBe(true);
    await wait(WORD); expect(o.r).toBe("ended");
  });
  it("lets a quick second effect wait for the first, and the word for both", async () => {
    audio.effect("right", 0); const o = outcome(audio.play(ids[0])); await wait(216);
    audio.effect("right", 1); await wait(200); expect(chimes()).toHaveLength(1);
    await wait(400); expect(chimes()).toHaveLength(2); expect(speech()).toHaveLength(0);
    await wait(1800); expect(speech()).toHaveLength(1); expect(o.r).toBe("ended");
  });
  it("gives way at once when the learner presses Play, but not to the replay that comes with a verdict", async () => {
    audio.effect("right", 0); await wait(200);
    void audio.unlock(); void audio.play(ids[0]); await wait(20);
    expect(phone.players[1]!.paused).toBe(true); expect(phone.players[1]!.ended).toBe(false); expect(speech()).toHaveLength(1);
    await wait(WORD);
    audio.effect("right", 0); void audio.unlock(); void audio.play(ids[0]);
    await wait(400); expect(speech()).toHaveLength(1); await wait(200); expect(speech()).toHaveLength(2);
  });
  it("is left out when the learner has gone on to the next word", async () => {
    void audio.play(ids[0]); await wait(300); audio.effect("right", 0); await wait(500);
    const o = outcome(audio.play(ids[1])); await wait(WORD);
    expect(o.r).toBe("ended"); await wait(1000); expect(chimes()).toHaveLength(0);
  });
  it("never holds the word back when the phone does not report the end of the effect", async () => {
    audio.effect("right", 0); phone.players[1]!.freeze();
    const o = outcome(audio.play(ids[0])); await wait(4000); expect(o.r).toBe("ended");
  });
  it("climbs with a run of right answers and stops climbing at the fifth", async () => {
    for (const step of [0, 1, 4, 9]) { audio.effect("right", step); await wait(800); }
    expect(new Set(chimes().map((s) => s.url)).size).toBe(3); expect(chimes()[3]!.url).toBe(chimes()[2]!.url);
  });
  it("is smooth, never clips and dies away", async () => {
    const { strike } = await import("../../src/platform/audio.ts"), x = strike([{ hz: 659.26, at: 0, ring: 0.22, level: 0.13 }, { hz: 987.77, at: 0.085, ring: 0.42, level: 0.14 }]);
    expect(x.length).toBe(Math.ceil(0.505 * 48_000));
    let peak = 0, jump = 0; for (let i = 1; i < x.length; i++) { peak = Math.max(peak, Math.abs(x[i]!)); jump = Math.max(jump, Math.abs(x[i]! - x[i - 1]!)); }
    expect(peak).toBeGreaterThan(0.1); expect(peak).toBeLessThan(0.35); expect(jump).toBeLessThan(0.06); expect(Math.abs(x.at(-1)!)).toBeLessThan(0.001);
  });
  it("is left out, without an error, before the first tap", async () => {
    phone.tap = false; audio.effect("wrong"); await wait(500);
    expect(phone.started).toEqual([]); expect(audio.snapshot().state).toBe("idle");
  });
});

describe("lock screen", () => {
  it("never writes media titles", async () => {
    const { readFileSync } = await import("node:fs");
    for (const f of ["audio.ts", "recorder.ts", "audio-session.ts"]) expect(readFileSync(new URL(`../../src/platform/${f}`, import.meta.url), "utf8")).not.toMatch(/mediaSession|MediaMetadata|document\.title/);
  });
});
