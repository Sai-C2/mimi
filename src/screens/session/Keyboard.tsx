import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";
import type { Suggestion } from "../../lib/composer.ts";
import { Icon } from "../../ui/icons.tsx";

/** The letters of a phone's QWERTY keyboard, each where the thumbs expect it. */
const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
/** Acts when the finger lands, like the phone's keyboard. A click without a finger (VoiceOver, a switch, a mouse key) works too. */
function useTouch(act: () => void, repeat = false) {
  const touched = useRef(-Infinity), timer = useRef<ReturnType<typeof setTimeout>>(undefined), run = useRef(act);
  run.current = act;
  const stop = () => clearTimeout(timer.current), lift = () => { touched.current = performance.now(); stop(); };
  useEffect(() => stop, []);
  return {
    // Focus stays in the field, so the caret does not move.
    onMouseDown: (e: Event) => e.preventDefault(),
    onPointerDown: (e: PointerEvent) => {
      if (e.button) return;
      e.preventDefault(); touched.current = performance.now(); run.current();
      if (repeat) { const again = () => { run.current(); timer.current = setTimeout(again, 75); }; stop(); timer.current = setTimeout(again, 420); }
    },
    onPointerUp: lift, onPointerCancel: lift, onPointerLeave: lift,
    // The click that follows a touch was already handled.
    onClick: () => { stop(); if (performance.now() - touched.current > 600) run.current(); },
  };
}
function Key({ name, class: c = "", repeat, onKey, children }: { name: string; class?: string; repeat?: boolean; onKey(): void; children: ComponentChildren }) {
  return <button type="button" class={`key ${c}`} tabIndex={-1} aria-label={name} {...(useTouch(onKey, repeat) as object)}><span>{children}</span></button>;
}
/** Acts on the tap and not on the touch, because the row can be swiped sideways. */
function Choice({ s, on, onPick }: { s: Suggestion; on: boolean; onPick(): void }) {
  return <button type="button" class="suggestion" tabIndex={-1} aria-pressed={on} onMouseDown={(e) => e.preventDefault()} onClick={onPick}><span class="vh">{s.kind} </span><span lang="ja">{s.text.length > 8 ? `…${s.text.slice(-7)}` : s.text}</span></button>;
}

/** Mimi's keyboard: romaji keys, a row of suggestions above them and the button that sends the answer below. */
export function Keyboard({ suggestions, picked, onKey, onErase, onPick, onPhone, children }: {
  suggestions: Suggestion[]; /** The suggestion that is in the field now. */ picked: Suggestion | undefined;
  onKey(k: string): void; onErase(): void; onPick(s: Suggestion): void; onPhone(): void; children: ComponentChildren;
}) {
  return (
    <div class="keys" role="group" aria-label="Japanese keyboard">
      <div class="suggestions" role="group" aria-label="Suggestions">
        {suggestions.length ? suggestions.map((s) => <Choice key={`${s.kind}${s.text}`} s={s} on={s === picked} onPick={() => onPick(s)} />) : <p class="cap muted">Type in romaji. Suggestions appear here.</p>}
      </div>
      {ROWS.map((row, i) => (
        <div key={i} class={`key-row r${i}`}>
          {[...row].map((k) => <Key key={k} name={k} onKey={() => onKey(k)}>{k}</Key>)}
          {i === 2 && <Key name="Delete" class="wide" repeat onKey={onErase}><Icon name="erase" /></Key>}
        </div>
      ))}
      <div class="key-row last">
        <Key name="Use the phone's keyboard" class="phone" onKey={onPhone}><Icon name="keys" /></Key>
        <Key name="n as its own sound" class="phone" onKey={() => onKey("ん")}>nn</Key>
        <Key name="long sound mark" class="phone" onKey={() => onKey("ー")}>ー</Key>
        <Key name="space" class="space" onKey={() => onKey(" ")}>space</Key>
        {children}
      </div>
    </div>
  );
}
