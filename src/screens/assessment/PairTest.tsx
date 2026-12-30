import { useEffect, useRef, useState } from "preact/hooks";
import { audio } from "../../platform/audio.ts";
import { HELD_OUT_VOICE, pairAudio, type Pair } from "../../types.ts";
import { Talk, verdict } from "../../ui/Buddy.tsx";
import { feedback } from "../../ui/feedback.ts";
import { Button, IconButton, PlayButton, Screen, useAudio, useOnce } from "../../ui/ui.tsx";
import { Intro, LastStep, TestFrame, useItems, type TestProps } from "./AssessmentScreen.tsx";
import { FinishEmpty } from "./FinishEmpty.tsx";

const BREAK_EVERY = 40;
/** How long the verdict stays before the next word plays. A miss gets more time to look at. */
const RIGHT_MS = 800, WRONG_MS = 1300;

export function PairTest(props: TestProps) {
  const { app, a, finish, leave } = props, items = useItems(props);
  const [on, setOn] = useState(false);
  const [rested, setRested] = useState(-1);
  const total = a.order.length, done = items.done;
  useEffect(() => { void audio.preload(a.order.filter((x) => !(x in a.results)).slice(0, 3).map(soundOf)); }, [done]);
  if (!total) return <FinishEmpty title="No sound pairs found" text="The course on this iPhone has no pairs to test." finish={() => finish()} leave={leave} />;
  if (items.over) return <LastStep finish={finish} leave={leave} />;
  if (!on) return (
    <Intro a={a} title="Sound pairs" unit="trial" resume={done} leave={leave} onStart={() => { setRested(done); setOn(true); }} rules={[
      "You hear one short word. Choose which of two spellings it was.",
      "A new voice reads every word. You won't hear this voice in the sessions.",
      "Mimi marks each answer, and the next word follows by itself.",
      <>If you aren't sure, guess. There is a break every {BREAK_EVERY} words.</>,
    ]} />
  );
  if (done > 0 && done % BREAK_EVERY === 0 && rested !== done) return (
    <Screen left={<IconButton icon="close" label="Leave the test. Your place is saved" onClick={leave} />} footer={<><Button onClick={() => { void audio.unlock(); setRested(done); }}>Continue</Button><Button variant="quiet" block onClick={leave}>Finish the rest later</Button></>}>
      <div class="stage"><p class="big-num">{done}<small class="muted"> of {total}</small></p><h1 class="h2">Time for a short break</h1><p class="muted measure">Rest your ears for a moment. Your answers are saved.</p></div>
    </Screen>
  );
  const key = items.key!;
  const [pairId, side] = key.split("/") as [string, "a" | "b"];
  const pair = app.course.pairs.find((p) => p.id === pairId);
  if (!pair) return <FinishEmpty title="This pair was removed" text="It is no longer part of the course. Go on to the next one." finish={async () => { if (await items.keep(key, { results: { ...a.results, [key]: false } })) await items.next(); }} leave={leave} />;
  return <TrialView key={key} pair={pair} side={side} sound={soundOf(key)} n={done} total={total} leave={leave} next={() => items.next()} silent={() => items.keep(key, { results: { ...a.results, [key]: false } })} answer={(chosen, ms) => {
    const correct = chosen === side;
    return items.keep(key, { results: { ...a.results, [key]: correct } }, { id: `${a.id}/${key}`, contrast: pair.contrast, pairId, voice: HELD_OUT_VOICE, side, correct, heldOut: true, ms, task: a.id });
  }} />;
}
const soundOf = (key: string) => { const [p, s] = key.split("/") as [string, "a" | "b"]; return pairAudio(p, s, HELD_OUT_VOICE); };

function TrialView({ pair, side, sound, n, total, leave, answer, silent, next }: { pair: Pair; side: "a" | "b"; sound: string; n: number; total: number; leave(): void; answer(side: "a" | "b", ms: number): Promise<boolean>; /** Stores a miss for a sound that could not be played. */ silent(): Promise<boolean>; next(): Promise<void> }) {
  const { snap, stateOf } = useAudio();
  const [heard, setHeard] = useState(false);
  const [picked, setPicked] = useState<"a" | "b" | null>(null);
  const from = useRef(0);
  const play = () => { void audio.unlock(); void audio.play(sound).then((r) => { if (r === "ended") { if (!from.current) from.current = performance.now(); setHeard(true); } }); };
  useEffect(play, []);
  const state = stateOf(sound);
  const once = useOnce(), live = useRef(true); useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const right = picked === side;
  const choose = (chosen: "a" | "b") => once(async () => {
    if (picked || !heard) return;
    if (!(await answer(chosen, Math.round(performance.now() - from.current))) || !live.current) return;
    setPicked(chosen);
    feedback.answer(chosen === side);
    setTimeout(() => { if (live.current) void next(); }, chosen === side ? RIGHT_MS : WRONG_MS);
  });
  return (
    <TestFrame class="pair" title="Sound pairs" count={`${n + 1} of ${total}`} done={n} total={total} leave={leave} footer={
      <div class="choices two" role="group" aria-label="Which word did you hear?">
        {(["a", "b"] as const).map((s) => (
          <button key={s} type="button" class="choice" data-picked={picked === s ? "" : undefined} data-tone={!picked ? undefined : picked !== s ? "dim" : right ? "right" : "wrong"} aria-pressed={picked === s} aria-disabled={!heard} onClick={() => void choose(s)}><span lang="ja">{pair[s].kana}</span></button>
        ))}
      </div>}>
      <div class="stage">
        <Talk busy={state === "playing"} right={picked ? right : undefined} mood={picked ? undefined : "ask"} title={<h1>{picked ? verdict(right, n) : "Which word did you hear?"}</h1>} />
        <PlayButton state={state} played={heard} onPress={() => !picked && play()} />
        <div class="ask">{state === "error" && <p class="small rust" role="alert">The sound could not be played. {snap.error ?? "Try again."} Nothing was marked.</p>}{state === "error" && !heard && <Button variant="quiet" small onClick={() => void once(async () => { if (await silent()) await next(); })}>Go on. It counts as a miss</Button>}</div>
        <p class="vh" role="status">{picked ? (right ? "Right" : "Not right") : ""}</p>
      </div>
    </TestFrame>
  );
}
