import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { audio } from "../../platform/audio.ts";
import type { Dialogue, Line } from "../../types.ts";
import { AiMark, Button, Ja, PlayButton, PlayGlyph, useAudio, useOnce } from "../../ui/ui.tsx";
import { MINE, press, useFocusOn, useKit, useTake, type Clip, type Take } from "./hooks.ts";
import { AudioTrouble, Frame, MicTrouble, RecordButton, Toggle } from "./parts.tsx";

/** One line at a time: hear it, say it with the model, then compare the two recordings by ear. Nothing is scored. */
export function Shadowing({ block, sub, left, lines, dialogue, at, onLine, onDone, doneLabel }: { block: string; sub?: string; left: number | null; lines: Line[]; dialogue: Dialogue; at: number; onLine(i: number): void; onDone(): void; doneLabel: string }) {
  const i = Math.min(Math.max(0, at), lines.length - 1), once = useOnce();
  const last = i >= lines.length - 1;
  return <ShadowLine key={i} {...{ block, left, dialogue, i }} sub={`${sub ? `${sub} · ` : ""}Line ${i + 1} of ${lines.length}`} line={lines[i]}
    footer={<Button onClick={() => void once(() => (last ? onDone() : onLine(i + 1)))}>{last ? doneLabel : "Next line"}</Button>} />;
}
/** Settings that should survive from one line to the next. */
let keepLoop = false, keepSlow = false;

function ShadowLine({ block, sub, left, line, dialogue, i, footer }: { block: string; sub: string; left: number | null; line: Line; dialogue: Dialogue; i: number; footer: ComponentChildren }) {
  const { app } = useKit(), { snap } = useAudio(), take = useTake(app);
  const [loop, setLoop] = useState(keepLoop), [slow, setSlow] = useState(keepSlow), [english, setEnglish] = useState(false);
  const [on, setOn] = useState(false), [failed, setFailed] = useState(false), [played, setPlayed] = useState(false);
  const head = useFocusOn<HTMLHeadingElement>(i);
  const run = useRef(0), want = useRef({ loop, slow });
  /** The model would end up in the learner's recording. */
  const busy = takes(take);
  want.current = { loop, slow };
  const start = async (gesture = true) => {
    if (busy) return;
    const t = ++run.current;
    if (gesture) void audio.unlock();
    setOn(true); setFailed(false); setPlayed(true);
    for (;;) {
      const { slow } = want.current;
      const r = slow && line.slow ? await audio.play(line.slow) : await audio.play(line.audio, slow ? { rate: 0.75 } : undefined);
      if (t !== run.current) return;
      if (r !== "ended") { setOn(false); setFailed(r === "error"); return; }
      if (!want.current.loop) break;
      // A gap about as long as a breath, so the learner can answer the line.
      await new Promise((f) => setTimeout(f, 900));
      if (t !== run.current) return;
      if (!want.current.loop) break;
    }
    setOn(false);
  };
  const halt = () => { run.current++; audio.stop(); setOn(false); };
  useEffect(() => {
    if ((navigator as { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? true) void start(false);
    return () => { run.current++; audio.stop(); };
  }, []);
  useEffect(() => { if (busy) { run.current++; setOn(false); } }, [take.state]);
  const state = on ? (snap.state === "loading" ? "loading" : "playing") : failed ? "error" : "idle";
  return (
    <Frame block={block} sub={sub} left={left} over={block === "Dialogue" ? "Extra time" : undefined} class="shadowing" footer={footer}>
      <div class="stack g3 shadow-text">
        <p class="cap who">{dialogue.speakers[line.speaker]?.name ?? line.speaker}</p>
        <h1 class="ja-xl" tabIndex={-1} ref={head}><Ja segs={line.segs} view="ruby" /></h1>
        {english && <p class="muted">{line.en}</p>}
        <AiMark origin={line.origin} />
      </div>
      <div class="row wrap chips">
        <fieldset class="contents" disabled={busy}><Toggle icon="loop" on={loop} onChange={(v) => { keepLoop = v; setLoop(v); }}>Loop</Toggle>
        <Toggle icon="slow" on={slow} onChange={(v) => { keepSlow = v; setSlow(v); }}>0.75×</Toggle></fieldset>
        <Toggle on={english} onChange={setEnglish}>English</Toggle>
      </div>
      {failed && <AudioTrouble error={snap.error} />}
      <div class="compare">
        <fieldset class="side" disabled={busy}>
          <p class="cap side-name">Model</p>
          <PlayButton size="md" state={state} played={played} label={on && loop ? "Stop" : undefined} whilePlaying={loop ? "stop" : "again"} onPress={() => (on && loop ? halt() : void start())} />
        </fieldset>
        <Mine take={take} />
      </div>
      <MicTrouble take={take} />
    </Frame>
  );
}
/** Recording, or about to. */
const takes = (t: Take) => t.recording || t.state === "asking";
/** The learner's side: record, then play back and record again. */
function Mine({ take }: { take: Take }) {
  const { stateOf } = useAudio(), s = stateOf(MINE);
  return (
    <div class="side">
      <p class="cap side-name">You</p>
      {take.blob && !take.recording ? (
        <div class="rec-wrap">
          <button type="button" class="rec mine" data-state={s} aria-label={s === "playing" ? "Playing your recording. Press to start again" : "Play your recording"} onClick={() => { void audio.unlock(); void audio.playBlob(take.blob!, MINE); }}>
            <PlayGlyph kind={s === "playing" ? "again" : "play"} />
          </button>
          <span class="play-label" aria-hidden="true">{s === "playing" ? "Playing" : s === "error" ? "Try again" : "Play"}</span>
          <Button variant="quiet" small icon="mic" onClick={() => void take.start()}>Again</Button>
        </div>
      ) : <RecordButton take={take} />}
    </div>
  );
}
/** Model and learner side by side. Filled is the model, outlined is the learner. */
export function Compare({ clip, take }: { clip: Clip; take: Take }) {
  return (
    <div class="compare">
      <fieldset class="side" disabled={takes(take)}><p class="cap side-name">Model</p><PlayButton size="md" state={clip.state} played={clip.starts > 0} onPress={press(clip)} /></fieldset>
      <Mine take={take} />
    </div>
  );
}
