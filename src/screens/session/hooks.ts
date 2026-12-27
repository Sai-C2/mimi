import { ownKeys } from "../../ui/keys.ts";
import { createContext, type RefObject } from "preact";
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { App } from "../../app/contract.ts";
import type { PlayState, RecorderState } from "../../platform/audio.contract.ts";
import { audio } from "../../platform/audio.ts";
import { recorder } from "../../platform/recorder.ts";
import { useAudio } from "../../ui/ui.tsx";

/* ───────── Shared by every step ───────── */
export type ReportTarget = { ref: string; label: string; cardId?: string; /** Runs after the note is saved. A card moves on by itself. */ after?(): void };
export type Kit = { app: App; /** Read out by VoiceOver through one persistent live region. */ announce(text: string): void; report(t: ReportTarget): void };
export const KitContext = createContext<Kit>(null as unknown as Kit);
export const useKit = () => useContext(KitContext);

/** Sends real foreground time once a second. A single tick is capped, so sleep is never counted. */
export const MAX_TICK_MS = 5000;
export function useSessionClock(app: App) {
  const latest = useRef(app);
  latest.current = app;
  useEffect(() => {
    let last = performance.now();
    const send = () => {
      const now = performance.now(), ms = Math.round(Math.min(MAX_TICK_MS, now - last));
      last = now;
      const a = latest.current;
      if (ms > 0 && a.progress.active && !a.progress.active.ended) void a.actions.event({ e: "tick", ms });
    };
    const change = () => { if (document.visibilityState === "hidden") send(); else last = performance.now(); };
    const timer = setInterval(() => { if (document.visibilityState === "visible") send(); }, 1000);
    document.addEventListener("visibilitychange", change);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", change); };
  }, []);
}

/** Moves focus to the new content without scrolling, so VoiceOver and keyboards start in the right place. */
export function useFocusOn<T extends HTMLElement>(key: unknown): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, [key]);
  return ref;
}

/**
 * Room for the keyboard. Mimi's own is pinned to the bottom and part of `form`. The phone's slides over the page without resizing it,
 * so the submit button (the last element of `form`) is moved above it. The page tightens up in both cases.
 */
export function useKeyboardRoom(form: RefObject<HTMLFormElement | null>, own: boolean, change: unknown) {
  useEffect(() => {
    const vv = window.visualViewport, screen = form.current?.closest<HTMLElement>(".screen"), keys = form.current?.querySelector<HTMLElement>(".keys");
    if (!screen) return;
    const fit = () => {
      const open = own || !!vv && vv.height < 560;
      screen.classList.toggle("kb", open); screen.classList.toggle("own", own);
      screen.style.setProperty("--kb", `${own ? keys?.offsetHeight ?? 0 : Math.max(0, Math.round(window.innerHeight - (vv?.height ?? 0)))}px`);
      const b = form.current?.querySelector<HTMLElement>(own ? ".field" : "button[type=submit]")?.getBoundingClientRect();
      if (!open || !b) return;
      const below = b.bottom + 12 - (own ? keys?.getBoundingClientRect().top ?? 0 : vv!.offsetTop + vv!.height);
      if (below > 0) window.scrollBy(0, below);
    };
    fit();
    vv?.addEventListener("resize", fit);
    return () => { vv?.removeEventListener("resize", fit); screen.classList.remove("kb", "own"); };
  }, [change, own]);
}

/**
 * iPhone opens the keyboard only for a focus that happens inside a tap. When the next screen starts with a field, call this in the tap:
 * a hidden field takes the keyboard and hands it over as soon as the real one appears. If none does, the keyboard closes again.
 */
export function keepKeyboard() {
  if (ownKeys.get()) return; // nothing to keep open
  let f = document.getElementById("kb-hold") as HTMLInputElement | null;
  if (!f) {
    f = Object.assign(document.createElement("input"), { id: "kb-hold", type: "text", tabIndex: -1, autocomplete: "off" });
    f.setAttribute("aria-hidden", "true"); f.setAttribute("autocapitalize", "none"); f.setAttribute("autocorrect", "off");
    f.style.cssText = "position:fixed;top:40%;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;pointer-events:none";
    document.body.append(f);
  }
  f.value = ""; f.focus({ preventScroll: true });
  setTimeout(() => { if (document.activeElement === f) f!.blur(); }, 1200);
}

/** Feedback that appears below the fold is brought above the fixed action, with as little movement as possible. */
export function useIntoView<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => { ref.current?.scrollIntoView({ block: "nearest" }); }, []);
  return ref;
}

/* ───────── Playing ───────── */
type Ended = "ended" | "stopped" | "error";
/** Browsers refuse sound before the first tap. */
const canAutoplay = () => (navigator as { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? true;

export type Clip = {
  state: PlayState; /** Line being played, -1 when nothing is. */ index: number;
  /** Times it was played to the end. */ heard: number; /** Times it was started. */ starts: number;
  failed: boolean; /** Why it failed, in plain words. */ error?: string; /** performance.now() at the end of the first full playback. */ firstEnd: RefObject<number>;
  play(): Promise<Ended>; stop(): void;
};
/** One sound or a list of lines, with a state that only this control owns. */
export function useClip(ids: string[], o: { auto?: boolean; rate?: number; gapMs?: number; onEnded?(): void } = {}): Clip {
  const { snap } = useAudio();
  const [s, set] = useState({ on: false, failed: false, index: -1, heard: 0, starts: 0 });
  const token = useRef(0), alive = useRef(true), firstEnd = useRef<number>(0), opts = useRef(o), list = useRef(ids);
  opts.current = o; list.current = ids;
  const play = useCallback(async (): Promise<Ended> => {
    const t = ++token.current, now = list.current, { rate, gapMs = 450 } = opts.current;
    set((x) => ({ ...x, on: true, failed: false, index: 0, starts: x.starts + 1 }));
    const r: Ended = !now.length || !now[0] ? "error"
      : now.length === 1 ? await audio.play(now[0], rate ? { rate } : undefined)
      : await audio.playAll(now, { gapMs, onItem: (index) => { if (t === token.current && alive.current) set((x) => ({ ...x, index })); } });
    if (t !== token.current || !alive.current) return "stopped";
    if (r === "ended" && !firstEnd.current) firstEnd.current = performance.now();
    set((x) => ({ ...x, on: false, index: -1, failed: r === "error", heard: x.heard + (r === "ended" ? 1 : 0) }));
    if (r === "ended") opts.current.onEnded?.();
    return r;
  }, []);
  const stop = useCallback(() => { token.current++; audio.stop(); if (alive.current) set((x) => ({ ...x, on: false, index: -1 })); }, []);
  useEffect(() => {
    alive.current = true;
    if (opts.current.auto && canAutoplay()) void play();
    return () => { alive.current = false; audio.stop(); };
  }, []);
  const state: PlayState = s.on ? (snap.state === "loading" ? "loading" : "playing") : s.failed ? "error" : "idle";
  return { state, index: s.index, heard: s.heard, starts: s.starts, failed: s.failed, error: s.failed ? snap.error : undefined, firstEnd, play, stop };
}
/** For a press: unlocks audio inside the gesture, then plays. */
export const press = (c: Clip) => () => { void audio.unlock(); void c.play(); };

/** The play control travels from the middle of the screen to its new place when the answer appears. Purely visual. */
export function useGlide() {
  const from = useRef<DOMRect | null>(null), to = useRef<HTMLDivElement>(null);
  const [n, bump] = useState(0);
  useLayoutEffect(() => {
    const a = from.current, el = to.current?.querySelector<HTMLElement>(".play");
    from.current = null;
    if (!a || !el || !el.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const b = el.querySelector(".disc")!.getBoundingClientRect(), s = a.width / b.width;
    const dx = a.x + a.width / 2 - (b.x + b.width / 2), dy = a.y + a.height / 2 - (b.y + b.height / 2);
    el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${s})` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(0.3, 0.75, 0.15, 1)" });
  }, [n]);
  return { to, /** Call with the old control still on screen, in the same handler that reveals. */ leave(el: HTMLElement | null) { from.current = el?.querySelector(".disc")?.getBoundingClientRect() ?? null; bump((x) => x + 1); } };
}

/* ───────── Recording ───────── */
export type Take = {
  state: RecorderState; blob: Blob | null; seconds: number; recording: boolean; blocked: boolean;
  start(): Promise<void>; stop(): Promise<void>; clear(): void;
};
export const MINE = "mine";
const MAX_TAKE_S = 30;
/** One temporary recording. It is dropped when the learner moves on. */
export function useTake(app: App): Take {
  const [state, setState] = useState<RecorderState>(recorder.state());
  const [blob, setBlob] = useState<Blob | null>(null);
  const [seconds, setSeconds] = useState(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    const off = recorder.subscribe(setState);
    return () => { alive.current = false; off(); recorder.discard(); };
  }, []);
  const stop = useCallback(async () => {
    if (recorder.state() !== "recording") return;
    const b = await recorder.stop();
    if (alive.current) setBlob(b && b.size > 0 ? b : null);
  }, []);
  useEffect(() => {
    if (state !== "recording") return;
    const t0 = performance.now();
    setSeconds(0);
    const id = setInterval(() => { const s = Math.floor((performance.now() - t0) / 1000); setSeconds(s); if (s >= MAX_TAKE_S) void stop(); }, 250);
    const hide = () => { if (document.visibilityState === "hidden") void stop(); };
    document.addEventListener("visibilitychange", hide);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", hide); };
  }, [state]);
  return {
    state, blob, seconds, recording: state === "recording", blocked: state === "denied" || state === "unsupported" || state === "error",
    async start() {
      audio.stop(); setBlob(null);
      const r = await recorder.start();
      if (alive.current) setState(r); else recorder.discard();
      if (!app.progress.settings.micAsked) void app.actions.saveSettings({ micAsked: true });
    },
    stop,
    clear() { recorder.discard(); setBlob(null); setSeconds(0); },
  };
}
