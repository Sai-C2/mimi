import { useEffect, useId, useRef, useState } from "preact/hooks";
import { liveKana } from "../../lib/kana.ts";
import { useKeyboardRoom } from "./hooks.ts";
import { Button } from "../../ui/ui.tsx";

/** One field that turns romaji into kana while typing. During IME composition nothing is touched. The button sits directly under the field, so both stay above the keyboard. */
export function KanaField({ label, hint, submitLabel, resetKey, multiline, onSubmit }: { label: string; hint?: string; submitLabel: string; /** A new value clears the field. */ resetKey: number; multiline?: boolean; onSubmit(text: string): unknown }) {
  const el = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [empty, setEmpty] = useState(true);
  const id = useId(), form = useRef<HTMLFormElement>(null);
  const convert = () => {
    const f = el.current;
    if (!f) return;
    const v = f.value, kana = liveKana(v);
    if (kana !== v) {
      const at = liveKana(v.slice(0, f.selectionStart ?? v.length)).length;
      f.value = kana;
      f.setSelectionRange(at, at);
    }
    setEmpty(!f.value.trim());
  };
  useEffect(() => {
    const f = el.current;
    if (!f) return;
    f.setAttribute("autocorrect", "off");
    const input = (e: Event) => { if (!(e as InputEvent).isComposing) convert(); else setEmpty(!f.value.trim()); };
    f.addEventListener("input", input);
    f.addEventListener("compositionend", convert);
    return () => { f.removeEventListener("input", input); f.removeEventListener("compositionend", convert); };
  }, []);
  useEffect(() => { const f = el.current; if (f) { f.value = ""; setEmpty(true); f.focus({ preventScroll: resetKey === 0 }); } }, [resetKey]);
  useKeyboardRoom(form, `${resetKey}.${hint}`);
  const attrs = {
    id, class: "field", lang: "ja", autocomplete: "off", autocapitalize: "none", spellcheck: false, enterkeyhint: "done" as const,
    "aria-describedby": hint ? `${id}-hint` : undefined, "aria-invalid": hint ? true : undefined,
    onKeyDown: (e: KeyboardEvent) => { if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); onSubmit(el.current!.value); } },
  };
  return (
    <form class="kana-form" noValidate ref={form} onSubmit={(e) => { e.preventDefault(); onSubmit(el.current!.value); }}>
      <label class="small muted" for={id}>{label}</label>
      {multiline ? <textarea {...(attrs as object)} ref={(x) => { el.current = x; }} rows={2} /> : <input {...(attrs as object)} ref={(x) => { el.current = x; }} type="text" inputMode="text" />}
      <p class="small rust field-hint" id={`${id}-hint`} role="alert">{hint}</p>
      <Button type="submit" aria-disabled={empty} class={empty ? "waiting" : ""}>{submitLabel}</Button>
    </form>
  );
}
