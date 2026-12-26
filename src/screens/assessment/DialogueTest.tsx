import { useEffect, useRef, useState } from "preact/hooks";
import { audio } from "../../platform/audio.ts";
import { Button, PlayButton, useAudio, useOnce } from "../../ui/ui.tsx";
import { lineKey } from "../../lib/measures.ts";
import { keepKeyboard } from "../session/hooks.ts";
import { HearAndType } from "./HearAndType.tsx";
import { Intro, TestFrame, type TestProps } from "./AssessmentScreen.tsx";

const LISTENS = 2;
/** Two listens, the questions, then every line once more to type. The questions come first, so typing cannot help them. `choices.listens` counts finished listens, so a reload cannot add one. `choices[i]` is the raw answer to question i. */
export function DialogueTest({ app, a, save, finish, leave }: TestProps) {
  const d = a.id === "base-dialogue" ? app.course.tests.a : app.course.tests.b;
  const [on, setOn] = useState(false);
  const [asking, setAsking] = useState(false);
  const listens = a.choices?.listens ?? 0;
  const total = d.questions.length, done = a.order.filter((x) => x in a.results).length;
  const typed = a.typed ?? {}, lines = d.lines.length, line = d.lines.findIndex((_, i) => !(lineKey(i) in typed)), typing = done === total;
  if (!on) return (
    <Intro a={a} title="New dialogue" unit={typing ? "line" : "question"} total={typing ? lines : total} resume={typing ? Object.keys(typed).length : done} leave={leave} onStart={() => { if (typing) keepKeyboard(); setOn(true); if (done) setAsking(true); }} rules={[
      d.setting,
      listens && !done ? `You have used ${listens} of ${LISTENS} listens.` : "You listen twice, all the way through, with no text.",
      `Then you answer ${total} questions from memory. `,
      `Last, you hear the ${lines} lines one at a time and type them. You can play each line again.`,
      "The transcript stays hidden afterwards. It would spoil the comparison between the two tests.",
    ]} />
  );
  if (typing) {
    if (line < 0) return null;
    return <TypeLine key={line} sound={d.lines[line]!.audio} n={line} total={lines} leave={leave} answer={(text) => { const patch = { typed: { ...typed, [lineKey(line)]: text } }; return line + 1 === lines ? finish(patch) : save(patch); }} />;
  }
  if (listens < LISTENS || !asking) return <Listen lines={d.lines.map((l) => l.audio)} listens={listens} leave={leave} onHeard={() => save({ choices: { ...a.choices, listens: listens + 1 } })} onAsk={() => setAsking(true)} />;
  const key = a.order.find((x) => !(x in a.results));
  if (key === undefined) return null;
  const q = d.questions[Number(key)];
  return <Ask key={key} n={done} total={total} q={q.q} options={q.options} leave={leave} answer={(i) => {
    const patch = { results: { ...a.results, [key]: i === q.answer }, choices: { ...a.choices, [key]: i } };
    return save(patch);
  }} />;
}

function TypeLine({ sound, n, total, leave, answer }: { sound: string; n: number; total: number; leave(): void; answer(text: string): Promise<boolean> }) {
  const { snap, stateOf } = useAudio(), once = useOnce();
  const [heard, setHeard] = useState(false);
  const play = () => { void audio.unlock(); void audio.play(sound).then((r) => r === "ended" && setHeard(true)); };
  useEffect(play, []);
  return (
    <TestFrame class="typing by-ear dictation" title="Type the lines" count={`${n + 1} of ${total}`} done={n} total={total} leave={leave}>
      <HearAndType multiline state={stateOf(sound)} heard={heard} error={snap.error} onPlay={play} onType={(text) => { if (n + 1 < total) keepKeyboard(); void once(() => answer(text)); }} />
    </TestFrame>
  );
}

function Listen({ lines, listens, leave, onHeard, onAsk }: { lines: string[]; listens: number; leave(): void; onHeard(): Promise<boolean>; onAsk(): void }) {
  const { snap } = useAudio();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [cut, setCut] = useState(false);
  /** Heard to the end, but not stored yet. The next press stores it and does not play again. */
  const [owed, setOwed] = useState(false);
  const live = useRef(true);
  useEffect(() => { live.current = true; audio.preload(lines); return () => { live.current = false; }; }, []);
  const over = listens >= LISTENS;
  const play = async () => {
    if (busy || over) return;
    if (owed) { setBusy(true); const ok = await onHeard(); if (live.current) { setBusy(false); setOwed(!ok); } return; }
    setBusy(true); setFailed(false); setCut(false);
    void audio.unlock();
    const r = await audio.playAll(lines, { gapMs: 450 });
    if (!live.current) return;
    const stored = r !== "ended" || (await onHeard());
    if (!live.current) return;
    setBusy(false); setFailed(r === "error"); setCut(r === "stopped"); setOwed(!stored);
  };
  const state = owed ? "idle" : failed ? "error" : busy ? (snap.state === "loading" ? "loading" : "playing") : "idle";
  return (
    <TestFrame title="New dialogue" leave={leave} footer={<Button disabled={!over} onClick={onAsk}>Go to the questions</Button>}>
      <div class="stage">
        <h1 class="h2">{over ? "You have listened twice" : listens ? "Listen once more" : "Listen to the whole conversation"}</h1>
        <div style={{ opacity: over ? 0.35 : 1 }} aria-hidden={over}><PlayButton state={state} onPress={play} whilePlaying="wait" label={owed ? "Save this listen" : busy ? "Playing" : failed ? "Try again" : over ? " " : "Play"} /></div>
        <div class="stack g2" style={{ alignItems: "center" }}>
          <span class="listens" aria-hidden="true">{Array.from({ length: LISTENS }, (_, i) => <i key={i} data-on={i < listens ? "" : undefined} />)}</span>
          <p class="small muted num">{busy ? `Listen ${listens + 1} of ${LISTENS}` : `${listens} of ${LISTENS} listens finished`}</p>
        </div>
        {failed ? <p class="small rust" role="alert">The sound stopped. {snap.error ?? ""} This listen wasn't counted.</p> : <p class="muted measure" style={{ minHeight: "3em" }}>{owed ? "You heard it to the end, but that could not be saved. Press again to save it." : cut ? "The sound was interrupted. This listen wasn't counted, so start it again." : over ? "Answer from memory now." : "It plays to the end without a pause. Nothing is written on the screen."}</p>}
      </div>
    </TestFrame>
  );
}

function Ask({ n, total, q, options, leave, answer }: { n: number; total: number; q: string; options: string[]; leave(): void; answer(i: number): Promise<boolean> }) {
  const [pick, setPick] = useState<number | null>(null);
  const once = useOnce();
  return (
    <TestFrame title="New dialogue" count={`${n + 1} of ${total}`} done={n} total={total} leave={leave} footer={<Button disabled={pick === null} onClick={() => { if (n + 1 === total) keepKeyboard(); void once(() => answer(pick!)); }}>{n + 1 === total ? "Go on to the lines" : "Next question"}</Button>}>
      <h1 class="h2" style={{ marginTop: "var(--s4)" }}>{q}</h1>
      <div class="choices" role="group" aria-label={q}>
        {options.map((o, i) => <button key={i} type="button" class="choice" data-picked={pick === i ? "" : undefined} aria-pressed={pick === i} onClick={() => setPick(i)}><span class="grow">{o}</span></button>)}
      </div>
      <p class="small muted">If you don't know, choose your best guess.</p>
    </TestFrame>
  );
}
