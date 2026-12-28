import { useEffect, useId, useRef, useState } from "preact/hooks";
import { adopt, choose, EMPTY, erase, spoken, suggest, type, type Draft, type Lexicon } from "../../lib/composer.ts";
import { liveKana } from "../../lib/kana.ts";
import { ownKeys, useOwnKeys } from "../../ui/keys.ts";
import { Button } from "../../ui/ui.tsx";
import { useKeyboardRoom } from "./hooks.ts";
import { Keyboard } from "./Keyboard.tsx";

/**
 * One field that turns romaji into kana while typing, with Mimi's keyboard or the phone's. Keys of a real keyboard work with both.
 * During IME composition nothing is touched. `words` adds kanji to the suggestions: only where kanji cannot give the answer away.
 */
export function KanaField({ label, asked, hint, submitLabel, resetKey, multiline, words, onSubmit }: { label: string; /** The page already asks this beside the field. */ asked?: boolean; hint?: string; submitLabel: string; /** A new value clears the field. */ resetKey: number; multiline?: boolean; words?: Lexicon; onSubmit(text: string): unknown }) {
  const el = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null), draft = useRef<Draft>(EMPTY);
  const [now, setNow] = useState<Draft>(EMPTY), own = useOwnKeys();
  const id = useId(), form = useRef<HTMLFormElement>(null), empty = !now.text.trim();
  const keep = (d: Draft) => { draft.current = d; setNow(d); };
  /** Takes over what the field holds now. */
  const read = (text = el.current!.value) => keep(adopt(draft.current, text, Math.min(el.current!.selectionStart ?? text.length, text.length)));
  /** A key of our keyboard: changes the draft and writes it into the field. */
  const edit = (change: (d: Draft) => Draft) => {
    const f = el.current!, from = f.selectionStart ?? f.value.length, to = f.selectionEnd ?? from;
    // Marked text is replaced, as everywhere else.
    if (to > from) { f.value = f.value.slice(0, from) + f.value.slice(to); f.setSelectionRange(from, from); }
    read();
    const d = change(draft.current);
    f.value = d.text; f.setSelectionRange(d.caret, d.caret); f.scrollTop = f.scrollHeight;
    if (document.activeElement !== f) f.focus({ preventScroll: true });
    keep(d);
  };
  const convert = () => {
    const f = el.current;
    if (!f) return;
    const v = f.value, kana = liveKana(v);
    if (kana !== v) {
      const at = liveKana(v.slice(0, f.selectionStart ?? v.length)).length;
      f.value = kana;
      f.setSelectionRange(at, at);
    }
    read();
  };
  const send = () => { read(); return onSubmit(spoken(draft.current)); };
  useEffect(() => {
    const f = el.current;
    if (!f) return;
    f.setAttribute("autocorrect", "off");
    const input = (e: Event) => { if (!(e as InputEvent).isComposing) convert(); else read(); };
    const moved = () => { if (document.activeElement === f) read(); };
    f.addEventListener("input", input);
    f.addEventListener("compositionend", convert);
    document.addEventListener("selectionchange", moved);
    return () => { f.removeEventListener("input", input); f.removeEventListener("compositionend", convert); document.removeEventListener("selectionchange", moved); };
  }, []);
  useEffect(() => { const f = el.current; if (f) { f.value = ""; keep(EMPTY); f.focus({ preventScroll: resetKey === 0 }); } }, [resetKey]);
  useKeyboardRoom(form, own, `${resetKey}.${hint}`);
  /** From a tap, so that iPhone opens or closes its keyboard at once. */
  const swap = (v: boolean) => { const f = el.current!; f.inputMode = v ? "none" : "text"; f.blur(); f.focus({ preventScroll: true }); ownKeys.set(v); };
  const attrs = {
    id, class: "field", lang: "ja", autocomplete: "off", autocapitalize: "none", spellcheck: false, enterkeyhint: "done" as const, inputMode: own ? "none" as const : "text" as const,
    "aria-describedby": hint ? `${id}-hint` : undefined, "aria-invalid": hint ? true : undefined,
    onKeyDown: (e: KeyboardEvent) => { if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); void send(); } },
  };
  const button = <Button type="submit" aria-disabled={empty} class={empty ? "waiting" : ""}>{submitLabel}</Button>;
  const list = own ? suggest(now, words) : [], picked = list.find((s) => (now.picked ? s.kind === now.picked.kind && now.picked.text.endsWith(s.text) : s.kind === "hiragana"));
  return (
    <form class="kana-form" noValidate ref={form} onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <label class={asked ? "vh" : "small muted"} for={id}>{label}</label>
      {multiline ? <textarea {...(attrs as object)} ref={(x) => { el.current = x; }} rows={2} /> : <input {...(attrs as object)} ref={(x) => { el.current = x; }} type="text" />}
      <p class="small rust field-hint" id={`${id}-hint`} role="alert">{hint}</p>
      {own
        ? <Keyboard suggestions={list} picked={picked} onKey={(k) => edit((d) => type(d, k))} onErase={() => edit(erase)} onPick={(s) => edit((d) => choose(d, s))} onPhone={() => swap(false)}>{button}</Keyboard>
        : <>{button}<Button variant="quiet" small class="use-own" onClick={() => swap(true)}>Use Mimi's keyboard</Button></>}
    </form>
  );
}
