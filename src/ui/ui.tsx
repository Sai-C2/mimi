import type { ButtonHTMLAttributes, ComponentChildren } from "preact";
import { useEffect, useId, useRef, useState } from "preact/hooks";
import type { Seg, Sentence, Token } from "../types.ts";
import type { PlayState } from "../platform/audio.contract.ts";
import { audio } from "../platform/audio.ts";
import { Icon, type IconName } from "./icons.tsx";

/* ───────── Frame ───────── */
export function Screen({ left, title, right, footer, center, children, class: c = "" }: { left?: ComponentChildren; title?: ComponentChildren; right?: ComponentChildren; footer?: ComponentChildren; center?: boolean; children: ComponentChildren; class?: string }) {
  const head = left || title || right;
  return (
    <div class={`screen ${c}`}>
      {head && <header class="screen-head"><div>{left}</div><div class="small" style={{ textAlign: "center" }}>{title}</div><div>{right}</div></header>}
      <main class={`screen-body ${center ? "center" : ""}`} style={head ? undefined : { paddingTop: "calc(var(--safe-t) + var(--s6))" }}>{children}</main>
      {footer && <div class="screen-foot">{footer}</div>}
    </div>
  );
}

type BtnProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "icon"> & { variant?: "primary" | "secondary" | "danger" | "quiet"; icon?: IconName; block?: boolean; small?: boolean; disabled?: boolean; children?: ComponentChildren };
export function Button({ variant = "primary", icon, block = variant === "primary", small, children, class: c, ...rest }: BtnProps) {
  return <button type="button" class={`btn btn-${variant} ${block ? "block" : ""} ${small ? "btn-small" : ""} ${c ?? ""}`} {...(rest as object)}>{icon && <Icon name={icon} />}{children}</button>;
}
export function IconButton({ icon, label, ...rest }: { icon: IconName; label: string } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "icon" | "label">) {
  return <button type="button" class="icon-btn" aria-label={label} {...(rest as object)}><Icon name={icon} /></button>;
}

/* ───────── Audio ───────── */
/** Subscribes to the shared engine. `stateOf(id)` is idle unless that id (or list key) is current. */
export function useAudio() {
  const [snap, set] = useState(audio.snapshot());
  useEffect(() => audio.subscribe(set), []);
  return { snap, stateOf: (id: string): PlayState => (snap.id === id ? snap.state : "idle") };
}
/** What a press does, drawn in the disc: play, start again, stop, or nothing while a test plays (the two arcs of the mark). */
export function PlayGlyph({ kind }: { kind: "play" | "again" | "stop" | "wait" }) {
  if (kind === "play") return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 4.8v14.4a.8.8 0 0 0 1.2.7l11.6-7.2a.8.8 0 0 0 0-1.4L9.2 4.1A.8.8 0 0 0 8 4.8z" /></svg>;
  if (kind === "stop") return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2" /></svg>;
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={kind === "again" ? "M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4v4h4" : "M7 9a4.2 4.2 0 0 1 0 6M11 6a8.4 8.4 0 0 1 0 12"} /></svg>;
}
/** The large play control. The label never says what is being played. */
export function PlayButton({ state, played, onPress, size = "lg", label, whilePlaying = "again" }: { state: PlayState; played?: boolean; onPress(): void; size?: "lg" | "md"; label?: string; /** What a press does while it plays. */ whilePlaying?: "again" | "stop" | "wait" }) {
  const text = label ?? (state === "playing" ? "Playing" : state === "loading" ? "Loading" : state === "error" ? "Try again" : played ? "Replay" : "Play");
  return (
    <div class="stack g2" style={{ alignItems: "center" }}>
      <button type="button" class={`play ${size}`} data-state={state} aria-label={state !== "playing" ? text : whilePlaying === "again" ? "Playing. Press to start again" : whilePlaying === "stop" ? "Playing. Press to stop" : "Playing"} aria-busy={state === "loading"} onClick={onPress}>
        <svg class="arcs" viewBox="0 0 208 132" aria-hidden="true" stroke-width="6" preserveAspectRatio="xMidYMid meet">
          <path class="arc a1" d="M181 40a46 46 0 0 1 0 52" /><path class="arc a2" d="M194 24a74 74 0 0 1 0 84" />
        </svg>
        <span class="disc">
          <PlayGlyph kind={state === "playing" ? whilePlaying : state === "error" || played ? "again" : "play"} />
        </span>
      </button>
      <span class="play-label" aria-hidden="true">{text}</span>
    </div>
  );
}
/** Small round speaker button for a line or word whose text is already visible. */
export function SayButton({ id, label, onPlayed }: { id: string; label: string; onPlayed?(): void }) {
  const { stateOf } = useAudio();
  const s = stateOf(id);
  return <button type="button" class="say-btn" data-state={s} aria-label={s === "error" ? `Audio failed. Try again: ${label}` : label} onClick={() => { void audio.unlock(); void audio.play(id).then((r) => r === "ended" && onPlayed?.()); }}><Icon name={s === "error" ? "replay" : "wave"} /></button>;
}

/* ───────── Japanese text ───────── */
export type JaView = "kana" | "kanji" | "ruby";
export function Ja({ segs, view = "ruby", class: c = "" }: { segs: Seg[]; view?: JaView; class?: string }) {
  return <span lang="ja" class={`${c} ${view === "ruby" && segs.some((s) => s.r) ? "has-ruby" : ""}`}>{segs.map((s, i) => <SegView key={i} s={s} view={view} />)}</span>;
}
function SegView({ s, view }: { s: Seg; view: JaView }) {
  if (s.t === " ") return view === "kana" ? <>{" "}</> : <wbr />;
  if (!s.r) return <>{s.t}</>;
  if (view === "kana") return <>{s.r}</>;
  if (view === "kanji") return <>{s.t}</>;
  return <ruby>{s.t}<rt>{s.r}</rt></ruby>;
}
/** A sentence whose words can be tapped. N5 words outside the 100 get a dotted line. `onWord` receives the token. */
export function JaSentence({ s, view, class: c = "", onWord }: { s: Sentence; view: JaView; class?: string; onWord?(t: Token): void }) {
  if (!onWord) return <Ja segs={s.segs} view={view} class={c} />;
  return (
    <span lang="ja" class={`${c} ${view === "ruby" ? "has-ruby" : ""}`}>
      {s.tokens.map((t, i) => t.word || t.note
        ? <button key={i} type="button" class={`tok ${t.note ? "" : "plain"}`} onClick={() => onWord(t)}>{t.segs.map((g, j) => <SegView key={j} s={g} view={view} />)}</button>
        : t.segs.map((g, j) => <SegView key={`${i}.${j}`} s={g} view={view} />))}
    </span>
  );
}
export function AiMark({ origin }: { origin: Sentence["origin"] }) {
  return origin === "ai" ? <span class="ai-mark"><Icon name="info" class="i16" />Not checked by a native speaker</span> : null;
}

/* ───────── Choices ───────── */
export type Tone = "right" | "wrong" | "dim" | undefined;
export function Choice({ children, tone, onPress, disabled, label }: { children: ComponentChildren; tone?: Tone; onPress?(): void; disabled?: boolean; label?: string }) {
  return (
    <button type="button" class="choice" data-tone={tone} aria-label={label} aria-disabled={disabled} onClick={() => !disabled && onPress?.()}>
      <span class="grow">{children}</span>
      {(tone === "right" || tone === "wrong") && <span class="mark"><Icon name={tone === "right" ? "check" : "cross"} /><span class="vh">{tone === "right" ? "Correct answer" : "Your answer, not correct"}</span></span>}
    </button>
  );
}

/* ───────── Sheet ───────── */
export function Sheet({ title, onClose, children }: { title: ComponentChildren; onClose(): void; children: ComponentChildren }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab" || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>("button,a[href],input,textarea")].filter((x) => !x.hasAttribute("disabled"));
      if (!f.length) return;
      const [a, z] = [f[0], f[f.length - 1]];
      if (e.shiftKey && (document.activeElement === a || document.activeElement === box.current)) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); before?.focus?.(); };
  }, []);
  return (
    <div class="sheet-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} ref={box}>
        <div class="row between"><h2 class="h2" id={id}>{title}</h2><IconButton icon="close" label="Close" onClick={onClose} /></div>
        {children}
      </div>
    </div>
  );
}

/* ───────── Small pieces ───────── */
export function Meter({ value, label }: { value: number; label: string }) {
  const p = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return <div class="meter" role="progressbar" aria-label={label} aria-valuenow={p} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${p}%` }} /></div>;
}
/** m:ss */
export const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Runs an async handler once until it settles, so a double tap cannot submit twice. */
export function useOnce() {
  const busy = useRef(false);
  return async (fn: () => Promise<unknown> | unknown) => { if (busy.current) return; busy.current = true; try { await fn(); } finally { busy.current = false; } };
}
