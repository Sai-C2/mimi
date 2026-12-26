import { useState } from "preact/hooks";
import { finalKana, hasKanji } from "../../lib/kana.ts";
import type { PlayState } from "../../platform/audio.contract.ts";
import { Button, PlayButton } from "../../ui/ui.tsx";
import { KanaField } from "../session/KanaField.tsx";

/** One sound and one field. It never says here if the answer was right. `onType("")` is "I can't tell". */
export function HearAndType({ state, heard, error, multiline, onPlay, onType }: { state: PlayState; heard: boolean; error?: string; multiline?: boolean; onPlay(): void; onType(text: string): void }) {
  const [hint, setHint] = useState("");
  const submit = (raw: string) => {
    const text = finalKana(raw).trim();
    if (!heard) return setHint("Listen first.");
    if (!text) return setHint("Type what you heard. Part of it is fine.");
    if (hasKanji(text)) return setHint("Use kana, not kanji. Type how it sounds.");
    onType(text);
  };
  return (
    <>
      <h1 class="vh" tabIndex={-1}>Type what you hear</h1>
      <div class="pair-play"><PlayButton size="md" state={state} played={heard} onPress={onPlay} /></div>
      {state === "error" && <p class="small rust" role="alert">The sound could not be played. {error ?? "Try again."} Nothing was marked.</p>}
      <KanaField label="Type what you hear" hint={hint} resetKey={0} multiline={multiline} submitLabel="Continue" onSubmit={submit} />
      <Button variant="quiet" small class="cant" aria-disabled={!heard} onClick={() => { if (heard) onType(""); }}>I can’t tell</Button>
    </>
  );
}
