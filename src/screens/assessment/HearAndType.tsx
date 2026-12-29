import { useRef, useState } from "preact/hooks";
import { finalKana, hasKanji } from "../../lib/kana.ts";
import type { PlayState } from "../../platform/audio.contract.ts";
import { Talk } from "../../ui/Buddy.tsx";
import { Button, PlayButton } from "../../ui/ui.tsx";
import { KanaField } from "../session/KanaField.tsx";

/** One sound and one field. The screen that follows says whether it was right. `onType("")` is "I can't tell". */
export function HearAndType({ state, heard, error, who, multiline, onPlay, onType }: { state: PlayState; heard: boolean; error?: string; /** Who says it. */ who?: string; multiline?: boolean; onPlay(): void; onType(text: string): void }) {
  const [hint, setHint] = useState(""), silent = useRef(false);
  // A sound that cannot be played must not hold up the test. Once it failed, the learner can go on without it.
  if (state === "error") silent.current = true;
  const free = heard || silent.current;
  const submit = (raw: string) => {
    const text = finalKana(raw).trim();
    if (!free) return setHint("Listen first.");
    if (!text) return setHint("Type what you heard. Part of it is fine.");
    if (hasKanji(text)) return setHint("Use kana, not kanji. Type how it sounds.");
    onType(text);
  };
  return (
    <>
      <h1 class="vh" tabIndex={-1}>Type what you hear</h1>
      <Talk who={who} busy={state === "playing"}><div class="say-it"><PlayButton size="md" state={state} played={heard} onPress={onPlay} /><p class="lead">Type what you hear.</p></div></Talk>
      {state === "error" && <p class="small rust" role="alert">The sound could not be played. {error ?? "Try again."} If it still fails, press “I can’t tell” to go on. It then counts as a miss.</p>}
      <KanaField label="Type what you hear" asked hint={hint} resetKey={0} multiline={multiline} submitLabel="Check" onSubmit={submit} />
      <Button variant="quiet" small class="cant" aria-disabled={!free} onClick={() => { if (free) onType(""); }}>I can’t tell</Button>
    </>
  );
}
