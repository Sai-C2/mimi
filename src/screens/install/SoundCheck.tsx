import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { audio } from "../../platform/audio.ts";
import { Button, PlayButton, useAudio } from "../../ui/ui.tsx";
import { SilentArt } from "./art.tsx";

export const HELLO = "check/hello";

/** Playing state and the help text. The caller supplies the frame and the footer. */
export function useSoundCheck() {
  const { snap, stateOf } = useAudio();
  const [played, setPlayed] = useState(false);
  const [help, setHelp] = useState(false);
  const state = stateOf(HELLO);
  const play = () => { void audio.unlock(); void audio.play(HELLO).then((r) => r === "ended" && setPlayed(true)); };
  const body = (
    <div class="stage">
      <PlayButton state={state} played={played} onPress={play} />
      {state === "error" && <p class="small rust" role="alert">The sound could not be played. {snap.error ?? "Try again."}</p>}
      {help && <SoundHelp />}
    </div>
  );
  return { body, played, help, showHelp: () => setHelp(true), state };
}
export function SoundHelp() {
  return (
    <div class="row top g4 reveal" style={{ textAlign: "left" }}>
      <div style={{ width: "72px", flex: "none" }}><SilentArt /></div>
      <ul class="stack g2 small grow">
        <li><b>Silent mode.</b> Turn it off with the switch or Action button on the side, or in Control Centre.</li>
        <li><b>Volume.</b> Press volume up while the sound plays.</li>
        <li><b>Headphones.</b> Check that the sound isn't going to another device.</li>
      </ul>
    </div>
  );
}
export function SoundCheckActions({ s, onHeard, extra }: { s: ReturnType<typeof useSoundCheck>; onHeard(): void; extra?: ComponentChildren }) {
  return (
    <>
      <Button disabled={!s.played} onClick={onHeard}>I heard it</Button>
      <Button variant="quiet" block onClick={s.showHelp} aria-expanded={s.help}>I can't hear anything</Button>
      {extra}
    </>
  );
}
