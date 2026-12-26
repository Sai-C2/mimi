import { useEffect, useRef, useState } from "preact/hooks";
import { audio } from "../../platform/audio.ts";
import { HELD_OUT_VOICE, pairAudio, type Pair } from "../../types.ts";
import { Button, IconButton, PlayButton, Screen, useAudio } from "../../ui/ui.tsx";
import { Intro, TestFrame, type TestProps } from "./AssessmentScreen.tsx";
import { FinishEmpty } from "./FinishEmpty.tsx";

const BREAK_EVERY = 40;
/** Time the chosen button stays marked before the next word plays. It says "recorded", never "right". */
const MARK_MS = 260;

export function PairTest({ app, a, save, finish, leave }: TestProps) {
  const [on, setOn] = useState(false);
  const [rested, setRested] = useState(-1);
  const total = a.order.length, done = a.order.filter((x) => x in a.results).length;
  useEffect(() => { audio.preload(a.order.filter((x) => !(x in a.results)).slice(0, 3).map(soundOf)); }, [done]);
  if (!total) return <FinishEmpty title="No sound pairs found" text="The course on this iPhone has no pairs to test." finish={() => finish()} leave={leave} />;
  if (!on) return (
    <Intro a={a} title="Sound pairs" unit="trial" resume={done} leave={leave} onStart={() => { setRested(done); setOn(true); }} rules={[
      "You hear one short word. Choose which of two spellings it was.",
      "A new voice reads every word. You won't hear this voice in the sessions.",
      "The test doesn't say if you were right. That keeps it a fair comparison later.",
      <>If you aren't sure, guess. There is a break every {BREAK_EVERY} words.</>,
    ]} />
  );
  if (done > 0 && done % BREAK_EVERY === 0 && rested !== done) return (
    <Screen left={<IconButton icon="close" label="Leave the test. Your place is saved" onClick={leave} />} footer={<><Button onClick={() => { void audio.unlock(); setRested(done); }}>Continue</Button><Button variant="quiet" block onClick={leave}>Finish the rest later</Button></>}>
      <div class="stage"><p class="big-num">{done}<small class="muted"> of {total}</small></p><h1 class="h2">Time for a short break</h1><p class="muted measure">Rest your ears for a moment. Your answers are saved.</p></div>
    </Screen>
  );
  const key = a.order.find((x) => !(x in a.results));
  if (!key) return null;
  const [pairId, side] = key.split("/") as [string, "a" | "b"];
  const pair = app.course.pairs.find((p) => p.id === pairId);
  if (!pair) return <FinishEmpty title="This pair was removed" text="It is no longer part of the course. Go on to the next one." finish={() => (done + 1 === total ? finish : save)({ results: { ...a.results, [key]: false } })} leave={leave} />;
  return <TrialView key={key} pair={pair} sound={soundOf(key)} n={done} total={total} leave={leave} answer={async (chosen, ms) => {
    const correct = chosen === side;
    const patch = { results: { ...a.results, [key]: correct } };
    if (!(await (done + 1 === total ? finish(patch) : save(patch)))) return false;
    await app.actions.trial({ contrast: pair.contrast, pairId, voice: HELD_OUT_VOICE, side, correct, heldOut: true, ms, task: a.id });
    return true;
  }} />;
}
const soundOf = (key: string) => { const [p, s] = key.split("/") as [string, "a" | "b"]; return pairAudio(p, s, HELD_OUT_VOICE); };

function TrialView({ pair, sound, n, total, leave, answer }: { pair: Pair; sound: string; n: number; total: number; leave(): void; answer(side: "a" | "b", ms: number): Promise<boolean> }) {
  const { snap, stateOf } = useAudio();
  const [heard, setHeard] = useState(false);
  const [picked, setPicked] = useState<"a" | "b" | null>(null);
  const from = useRef(0);
  const play = () => { void audio.unlock(); void audio.play(sound).then((r) => { if (r === "ended") { if (!from.current) from.current = performance.now(); setHeard(true); } }); };
  useEffect(play, []);
  const state = stateOf(sound);
  const choose = (side: "a" | "b") => {
    if (picked || !heard) return;
    setPicked(side);
    const ms = Math.round(performance.now() - from.current);
    setTimeout(() => void answer(side, ms).then((ok) => { if (!ok) setPicked(null); }), MARK_MS);
  };
  return (
    <TestFrame class="pair" title="Sound pairs" count={`${n + 1} of ${total}`} done={n} total={total} leave={leave} footer={
      <div class="choices two" role="group" aria-label="Which word did you hear?">
        {(["a", "b"] as const).map((s) => (
          <button key={s} type="button" class="choice" data-picked={picked === s ? "" : undefined} data-tone={picked && picked !== s ? "dim" : undefined} aria-pressed={picked === s} aria-disabled={!heard} onClick={() => choose(s)}><span lang="ja">{pair[s].kana}</span></button>
        ))}
      </div>}>
      <div class="stage">
        <PlayButton state={state} played={heard} onPress={() => !picked && play()} />
        <div class="ask">{state === "error"
          ? <p class="small rust" role="alert">The sound could not be played. {snap.error ?? "Try again."} Nothing was marked.</p>
          : <h1 class="lead" style={{ fontWeight: 400 }}>Which word did you hear?</h1>}</div>
        <p class="vh" role="status">{picked ? "Answer saved" : ""}</p>
      </div>
    </TestFrame>
  );
}
