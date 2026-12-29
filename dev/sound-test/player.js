"use strict";
(() => {
  // src/platform/audio-session.ts
  var recording = false;
  function apply() {
    const s = navigator.audioSession, type = recording ? "play-and-record" : "playback";
    if (!s || s.type === type) return;
    try {
      s.type = type;
    } catch {
    }
  }
  var sessionForPlayback = apply;

  // src/platform/audio.ts
  var LOAD_MS = 15e3;
  var POLL_MS = 250;
  var STUCK = 3;
  var GIVE_UP = 9;
  var CLIP_RATE = 24e3;
  var FULL_RATE = 48e3;
  var LEAD = 0.1;
  var MAX_READY = 18e6;
  var MISSING = "This sound is not on your iPhone yet. Connect to the internet, then try again.";
  var DAMAGED = "This sound file could not be opened. Try again.";
  var PAUSED = "Your iPhone paused the sound. Try again.";
  var SoundError = class extends Error {
  };
  var baseUrl = (file) => new URL(file, document.baseURI).href;
  var within = (p, ms, message) => {
    let t;
    return Promise.race([p, new Promise((_, no) => {
      t = setTimeout(() => no(new SoundError(message)), ms);
    })]).finally(() => clearTimeout(t));
  };
  var snap = { state: "idle", id: null };
  var listeners = /* @__PURE__ */ new Set();
  var emit = (s) => {
    snap = s;
    for (const f of [...listeners]) f(s);
  };
  var current = null;
  function begin() {
    if (byHand && performance.now() - askedAt > SAME_PRESS) silenceEffects();
    finish();
    let end;
    const ended = new Promise((r) => {
      end = () => r("stopped");
    });
    return current = { live: true, sounding: null, silence() {
    }, again() {
    }, end, ended };
  }
  function finish() {
    const r = current;
    current = null;
    if (r) {
      r.live = false;
      r.silence();
      r.end();
    }
  }
  function wav(samples, rate, lead = LEAD) {
    const skip = Math.round(lead * rate), n = skip + samples.length, v = new DataView(new ArrayBuffer(44 + n * 2));
    const text = (at, t) => {
      for (let i = 0; i < t.length; i++) v.setUint8(at + i, t.charCodeAt(i));
    };
    text(0, "RIFF");
    v.setUint32(4, 36 + n * 2, true);
    text(8, "WAVEfmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, rate, true);
    v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    text(36, "data");
    v.setUint32(40, n * 2, true);
    for (let i = 0; i < samples.length; i++) v.setInt16(44 + (skip + i) * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true);
    return { url: URL.createObjectURL(new Blob([v.buffer], { type: "audio/wav" })), seconds: n / rate, bytes: v.byteLength };
  }
  var speech = null;
  var chime = null;
  var hush = null;
  var dead = false;
  var byHand = false;
  var isTap = () => navigator.userActivation?.isActive ?? true;
  var quietly = (el) => {
    try {
      void el.play()?.catch(() => {
      });
    } catch {
    }
  };
  var player = () => ({ el: new Audio(), open: false });
  function wake() {
    sessionForPlayback();
    const tap = isTap();
    if (dead && tap && !current?.sounding) {
      speech = null;
      dead = false;
    }
    speech ??= player();
    chime ??= player();
    if (!tap) return;
    for (const p of [speech, chime]) {
      if (p.open) continue;
      p.open = true;
      if (!p.el.paused) continue;
      hush ??= wav(new Float32Array(0), CLIP_RATE);
      p.el.src = hush.url;
      p.el.play()?.catch((e) => {
        if (e?.name === "NotAllowedError") p.open = false;
      });
    }
  }
  if (typeof document !== "undefined") {
    const turn = () => {
      if (document.visibilityState === "visible") return current?.again();
      if (current?.sounding) speech?.el.pause();
      else for (const p of [speech, chime]) if (p?.el.paused) {
        p.el.removeAttribute("src");
        p.el.load();
      }
    };
    document.addEventListener("visibilitychange", turn);
    addEventListener("pageshow", turn);
  }
  var semis = (n) => 2 ** (n / 12);
  var CLIMB = [0, 2, 4, 7, 9];
  var EFFECTS = {
    right: (step) => {
      const k = 659.26 * semis(CLIMB[step]);
      return [{ hz: k, at: 0, ring: 0.22, level: 0.13 }, { hz: k * semis(7), at: 0.085, ring: 0.42, level: 0.14 }];
    },
    wrong: () => [{ hz: 233.08, at: 0, ring: 0.2, level: 0.2 }, { hz: 174.61, at: 0.11, ring: 0.3, level: 0.2 }],
    done: () => [523.25, 659.26, 783.99, 1046.5, 1318.51].map((hz, i) => ({ hz, at: i * 0.1, ring: i === 4 ? 1.1 : 0.5, level: 0.12 }))
  };
  function strike(notes, rate = FULL_RATE) {
    const out = new Float32Array(Math.ceil(Math.max(...notes.map((n) => n.at + n.ring)) * rate)), rise = 8e-3, floor = 1e-4;
    for (const n of notes) for (const [partial, share] of [[1, 1], [3, 0.12]]) {
      const top = n.level * share, from = Math.round(n.at * rate), w = 2 * Math.PI * n.hz * partial;
      for (let i = 0; i < n.ring * rate && from + i < out.length; i++) {
        const t = i / rate, level = t < rise ? floor * (top / floor) ** (t / rise) : top * (floor / top) ** ((t - rise) / (n.ring - rise));
        out[from + i] += Math.sin(w * t) * level;
      }
    }
    return out;
  }
  var struck = /* @__PURE__ */ new Map();
  var SAME_PRESS = 100;
  var FRESH = 300;
  var LATE = 3e3;
  var speaking = false;
  var ringing = null;
  var queued = null;
  var askedAt = -Infinity;
  var next = null;
  function ring(s) {
    const { el } = chime, mine = ringing = setTimeout(rung, s.seconds * 1e3 + 700);
    el.src = s.url;
    el.onended = () => {
      if (el.ended) rung();
    };
    el.onerror = rung;
    const refused = () => {
      if (ringing === mine) rung();
    };
    try {
      el.play()?.catch(refused);
    } catch {
      refused();
    }
  }
  function hushEffect() {
    if (ringing === null) return;
    clearTimeout(ringing);
    ringing = null;
    const { el } = chime;
    el.onended = el.onerror = null;
    if (!el.ended) el.pause();
  }
  function rung() {
    hushEffect();
    const s = queued, go = next;
    queued = null;
    if (s) return ring(s);
    next = null;
    go?.();
  }
  function silenceEffects() {
    queued = null;
    hushEffect();
  }
  function spoken(whole) {
    speaking = false;
    const s = queued;
    queued = null;
    if (s && performance.now() - askedAt < (whole ? LATE : FRESH)) ring(s);
  }
  var manifest = null;
  var ready = /* @__PURE__ */ new Map();
  var pending = /* @__PURE__ */ new Map();
  var readyBytes = 0;
  async function get(url, cache) {
    const r = await fetch(url, cache && { cache }).catch(() => null);
    if (!r?.ok) throw new SoundError(MISSING);
    return r;
  }
  var readManifest = () => manifest ??= get(baseUrl("audio-manifest.json")).then((r) => r.json()).catch((e) => {
    manifest = null;
    throw e instanceof SoundError ? e : new SoundError(MISSING);
  });
  var open = async (bytes, rate) => {
    const b = await new OfflineAudioContext(1, 1, rate).decodeAudioData(bytes).catch(() => {
      throw new SoundError(DAMAGED);
    });
    return wav(b.getChannelData(0), b.sampleRate);
  };
  var gone = () => {
    if (typeof window !== "undefined") window.dispatchEvent(new Event("mimi:discarded"));
  };
  async function discard(url, bad) {
    if (typeof caches === "undefined") return;
    const x = new Uint8Array(bad);
    for (const name of await caches.keys()) {
      if (!name.startsWith("mimi-")) continue;
      const cache = await caches.open(name), hit = await cache.match(url);
      const y = hit && new Uint8Array(await hit.arrayBuffer());
      if (y && y.length === x.length && y.every((v, i) => v === x[i]) && await cache.delete(url)) gone();
    }
  }
  async function clip(url) {
    const bytes = await (await get(url)).arrayBuffer();
    for (let n = 0; n < 2; n++) try {
      return await open(bytes.slice(0), CLIP_RATE);
    } catch {
    }
    await discard(url, bytes).catch(() => {
    });
    return open(await (await get(url, "reload")).arrayBuffer(), CLIP_RATE);
  }
  function remember(id, s) {
    ready.set(id, s);
    readyBytes += s.bytes;
    for (const [old, x] of ready) {
      if (readyBytes <= MAX_READY || old === id) break;
      if (current?.sounding === x) continue;
      ready.delete(old);
      readyBytes -= x.bytes;
      URL.revokeObjectURL(x.url);
    }
  }
  function load(id) {
    const have = ready.get(id);
    if (have) {
      ready.delete(id);
      ready.set(id, have);
      return Promise.resolve(have);
    }
    let job = pending.get(id);
    if (!job) {
      job = within((async () => {
        const item = (await readManifest()).items[id];
        if (!item) throw new SoundError(MISSING);
        return clip(baseUrl(item.file));
      })(), LOAD_MS, MISSING).then((s) => {
        remember(id, s);
        return s;
      }).finally(() => pending.delete(id));
      pending.set(id, job);
    }
    return job;
  }
  var fail = (run, id, error) => {
    if (!run.live) return "stopped";
    run.silence();
    current = null;
    run.live = false;
    emit({ state: "error", id, error });
    return "error";
  };
  function sound(run, id, s, rate, broken = DAMAGED) {
    return new Promise((done) => {
      const { el } = speech;
      let last = 0, stuck = 0, waiting = true, over = false;
      const drop = () => {
        if (over) return;
        over = true;
        clearInterval(timer);
        el.onended = el.onerror = null;
        const whole = el.ended;
        if (!whole) el.pause();
        run.silence = run.again = () => {
        };
        run.sounding = null;
        if (next === go) next = null;
        if (!waiting) spoken(whole);
      };
      const end = (r) => {
        drop();
        done(r);
      };
      const load2 = (at) => {
        el.src = s.url;
        el.defaultPlaybackRate = el.playbackRate = rate;
        if (at) el.currentTime = at;
      };
      const go = () => {
        waiting = false;
        speaking = true;
        if (document.visibilityState !== "hidden") quietly(el);
      };
      const timer = setInterval(() => {
        if (waiting) return;
        if (el.ended) return end("ended");
        if (el.currentTime !== last || document.visibilityState === "hidden") {
          last = el.currentTime;
          stuck = 0;
          return;
        }
        stuck++;
        if (stuck === STUCK) go();
        else if (stuck === STUCK * 2) {
          load2(last);
          go();
        } else if (stuck >= GIVE_UP) {
          dead = true;
          end(fail(run, id, PAUSED));
        }
      }, POLL_MS);
      run.sounding = s;
      run.silence = drop;
      run.again = () => {
        stuck = 0;
        if (!waiting && el.paused && !el.ended) go();
      };
      el.onended = () => end("ended");
      el.onerror = () => end(fail(run, id, broken));
      load2(0);
      if (ringing !== null) next = go;
      else go();
    });
  }
  async function one(run, id, get2, rate, quiet = false, onStart) {
    if (!quiet || !ready.has(id)) emit({ state: "loading", id });
    wake();
    let s;
    try {
      s = await get2();
    } catch (e) {
      return fail(run, id, e instanceof SoundError ? e.message : DAMAGED);
    }
    if (!run.live) return "stopped";
    emit({ state: "playing", id });
    onStart?.();
    return run.live ? sound(run, id, s, rate) : "stopped";
  }
  async function settle(run, work) {
    const r = await Promise.race([work, run.ended]);
    if (r === "ended" && current === run) {
      current = null;
      run.live = false;
      emit({ state: "idle", id: null });
    }
    return r;
  }
  var audio = {
    async unlock() {
      byHand = true;
      queueMicrotask(() => {
        byHand = false;
      });
      wake();
    },
    play(id, opts) {
      const run = begin();
      return settle(run, one(run, id, () => load(id), opts?.rate ?? 1));
    },
    playAll(ids, { gapMs = 0, onItem } = {}) {
      const run = begin();
      return settle(run, (async () => {
        if (!ids.length) return fail(run, "", MISSING);
        for (const [i, id] of ids.entries()) {
          if (i && gapMs) await new Promise((r2) => setTimeout(r2, gapMs));
          if (!run.live) return "stopped";
          if (ids[i + 1]) void load(ids[i + 1]).catch(() => {
          });
          const r = await one(run, id, () => load(id), 1, i > 0, () => onItem?.(i));
          if (r !== "ended") return r;
        }
        return "ended";
      })());
    },
    playBlob(blob, id = "blob") {
      const run = begin();
      return settle(run, (async () => {
        emit({ state: "loading", id });
        wake();
        const s = await blob.arrayBuffer().then((b) => open(b, FULL_RATE)).catch(() => ({ url: URL.createObjectURL(blob), seconds: 0, bytes: 0 }));
        const free = () => URL.revokeObjectURL(s.url);
        if (!run.live) {
          free();
          return "stopped";
        }
        emit({ state: "playing", id });
        return sound(run, id, s, 1, "Your recording could not be played. Record it again.").finally(free);
      })());
    },
    effect(name, step = 0) {
      try {
        const n = name === "right" ? Math.min(step, CLIMB.length - 1) : 0, key = name + n;
        let s = struck.get(key);
        if (!s) struck.set(key, s = wav(strike(EFFECTS[name](n)), FULL_RATE, 0.01));
        wake();
        if (!chime.open) return;
        askedAt = performance.now();
        if (speaking || ringing !== null) queued = s;
        else ring(s);
      } catch {
      }
    },
    stop() {
      finish();
      if (snap.state !== "idle") emit({ state: "idle", id: null });
    },
    preload(ids) {
      void (async () => {
        for (const id of ids) await load(id).catch(() => {
        });
      })();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    snapshot: () => snap
  };

  // dev/sound-test/engine.ts
  globalThis.mimi = audio;
})();
