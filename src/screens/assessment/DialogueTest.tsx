import { useEffect, useRef, useState } from "preact/hooks";
import { audio } from "../../platform/audio.ts";
import { Button, Choice, PlayButton, useAudio, useOnce } from "../../ui/ui.tsx";
import { checkDictation } from "../../lib/answer.ts";
import { optionOrder } from "../../lib/options.ts";
import { sayer, someone, Talk } from "../../ui/Buddy.tsx";
import { feedback } from "../../ui/feedback.ts";
import { Verdict } from "../session/parts.tsx";
import { lineKey } from "../../lib/measures.ts";
import { keepKeyboard } from "../session/hooks.ts";
import { HearAndType } from "./HearAndType.tsx";
import { Intro, LastStep, TestFrame, useItems, type TestProps } from "./AssessmentScreen.tsx";

const LISTENS = 2;
/** Two listens, the questions, then every line once more to type. The questions come first, so typing cannot help them. `choices.listens` counts finished listens, so a reload cannot add one. `choices[i]` is the raw answer to question i. */
export function DialogueTest(props: TestProps) {
  const { app, a, save, finish, leave } = props, items = useItems(props);
  const d = a.id === "base-dialogue" ? app.course.tests.a : app.course.tests.b;
  const [on, setOn] = useState(false);
  const [asking, setAsking] = useState(false);
  /** The line whose verdict is on screen. It is already stored. */ const [heldLine, holdLine] = useState<number | null>(null);
  /** Listens that ended, and listens given up because the sound failed. The second kind is never counted as heard. */ const heard = a.choices?.listens ?? 0, skipped = a.choices?.skipped ?? 0, listens = heard + skipped;
  const total = d.questions.length, done = items.done;
  const typed = a.typed ?? {}, lines = d.lines.length, line = heldLine ?? d.lines.findIndex((_, i) => !(lineKey(i) in typed)), typing = items.over;
  if (!on) return (
    <Intro a={a} title="New dialogue" unit={typing ? "line" : "question"} total={typing ? lines : total} resume={typing ? Object.keys(typed).length : done} leave={leave} onStart={() => { if (typing) keepKeyboard(); setOn(true); if (done) setAsking(true); }} rules={[
      d.setting,
      skipped && listens < LISTENS ? "The sound failed in one listen. You have one listen left." : skipped ? `You heard the conversation ${heard} of ${LISTENS} times, because the sound failed.` : listens && !done ? `You have used ${listens} of ${LISTENS} listens.` : "You listen twice, all the way through, with no text.",
      `Then you answer ${total} questions from memory. `,
      `Last, you hear the ${lines} lines one at a time and type them. You can play each line again.`,
      "Mimi marks each answer. After the last test, you can read the whole conversation and the right answers.",
    ]} />
  );
  if (typing) {
    if (line < 0) return <LastStep finish={finish} leave={leave} />;
    return <TypeLine key={line} who={sayer(app.course, d.lines[line]!.audio)} sound={d.lines[line]!.audio} kana={d.lines[line]!.kana} n={line} total={lines} leave={leave}
      answer={async (text) => { holdLine(line); const ok = await save({ typed: { ...typed, [lineKey(line)]: text } }); if (!ok) holdLine(null); return ok; }}
      next={async () => { if (line + 1 === lines) await finish(); holdLine(null); }} />;
  }
  if (listens < LISTENS || !asking) return <Listen lines={d.lines.map((l) => l.audio)} listens={listens} skipped={skipped} leave={leave} onHeard={(n) => save({ choices: { ...a.choices, listens: n } })} onSkip={() => save({ choices: { ...a.choices, skipped: skipped + 1 } })} onAsk={() => setAsking(true)} />;
  const key = items.key!;
  const q = d.questions[Number(key)];
  return <Ask key={key} n={done} total={total} q={q.q} options={q.options} order={optionOrder(`${d.id}/${key}`, q.options.length)} right={q.answer} leave={leave} next={() => items.next(true)}
    answer={(i) => items.keep(key, { results: { ...a.results, [key]: i === q.answer }, choices: { ...a.choices, [key]: i } })} />;
}

function TypeLine({ who, sound, kana, n, total, leave, answer, next }: { who: string; sound: string; kana: string; n: number; total: number; leave(): void; answer(text: string): Promise<boolean>; next(): Promise<void> }) {
  const { snap, stateOf } = useAudio(), once = useOnce();
  const [heard, setHeard] = useState(false);
  const play = () => { void audio.unlock(); void audio.play(sound).then((r) => r === "ended" && setHeard(true)); };
  /** null until it is typed and stored. */ const [typed, setTyped] = useState<string | null>(null), go = useRef<HTMLDivElement>(null);
  useEffect(play, []);
  useEffect(() => { if (typed !== null) go.current?.querySelector("button")?.focus({ preventScroll: true }); }, [typed]);
  const send = (text: string) => once(async () => { if (await answer(text)) { setTyped(text); feedback.answer(!!text && checkDictation(text, kana).correct); } });
  if (typed !== null) {
    const r = checkDictation(typed, kana);
    return (
      <TestFrame title="Type the lines" count={`${n + 1} of ${total}`} done={n + 1} total={total} leave={leave} footer={<div ref={go}><Button onClick={() => { if (n + 1 < total) keepKeyboard(); void once(next); }}>{n + 1 === total ? "See the result" : "Next line"}</Button></div>}>
        <div class="stage">
          <Talk who={who} right={!!typed && r.correct} title={<h1>{!typed ? "No problem." : r.correct ? r.message.startsWith("Close") ? "Close enough!" : "Right! Every sound." : <>Not quite. <span class="num">{r.right} of {r.total}</span> sounds right.</>}</h1>}><p class="small">{typed ? <>You typed <span lang="ja">{typed}</span></> : "This line counts as a miss."}</p></Talk>
          <PlayButton size="md" state={stateOf(sound)} played onPress={play} />
        </div>
      </TestFrame>
    );
  }
  return (
    <TestFrame class="typing by-ear dictation" title="Type the lines" count={`${n + 1} of ${total}`} done={n} total={total} leave={leave}>
      <HearAndType multiline who={who} state={stateOf(sound)} heard={heard} error={snap.error} onPlay={play} onType={(text) => void send(text)} />
    </TestFrame>
  );
}

function Listen({ lines, listens, skipped, leave, onHeard, onSkip, onAsk }: { lines: string[]; /** Heard and skipped ones together. */ listens: number; skipped: number; leave(): void; onHeard(n: number): Promise<boolean>; onSkip(): Promise<boolean>; onAsk(): void }) {
  const { snap } = useAudio();
  const [busy, setBusy] = useState(false);
  const [cut, setCut] = useState(false);
  /** A sound that cannot be played must not hold up the test for ever. A failure belongs to the listen it happened in, `at`. Once that one is stored, also by a skip whose save seemed to fail, it offers nothing any more. */
  const [fail, setFail] = useState({ at: -1, n: 0, on: false });
  const failed = fail.on && fail.at === listens, fails = fail.at === listens ? fail.n : 0;
  const heard = listens - skipped;
  /** How many listens were heard to the end. A listen that is not stored yet is owed: the next press stores it and does not play again. If the save got through after all, nothing is owed. */
  const [ended, setEnded] = useState(0), owed = heard < ended;
  const live = useRef(true);
  useEffect(() => { live.current = true; void audio.preload(lines); return () => { live.current = false; }; }, []);
  /** Only a save that is over can have failed. */ const unsaved = owed && !busy;
  const over = listens >= LISTENS;
  const play = async () => {
    if (busy || over) return;
    if (owed) { setBusy(true); await onHeard(ended); if (live.current) setBusy(false); return; }
    setBusy(true); setFail((f) => ({ ...f, on: false })); setCut(false);
    void audio.unlock();
    const r = await audio.playAll(lines, { gapMs: 450 });
    if (!live.current) return;
    if (r === "ended") { setEnded(heard + 1); await onHeard(heard + 1); if (!live.current) return; }
    setBusy(false); if (r === "error") setFail((f) => ({ at: listens, n: (f.at === listens ? f.n : 0) + 1, on: true })); setCut(r === "stopped");
  };
  const state = unsaved ? "idle" : failed ? "error" : busy ? (owed || snap.state === "loading" ? "loading" : "playing") : "idle";
  return (
    <TestFrame title="New dialogue" leave={leave} footer={<Button disabled={!over} onClick={onAsk}>Go to the questions</Button>}>
      <div class="stage">
        <h1 class="h2">{over ? skipped ? "Go on to the questions" : "You have listened twice" : listens ? "Listen once more" : "Listen to the whole conversation"}</h1>
        <div style={{ opacity: over ? 0.35 : 1 }} aria-hidden={over}><PlayButton state={state} onPress={play} whilePlaying="wait" label={unsaved ? "Save this listen" : busy ? (owed ? "Saving" : snap.state === "loading" ? "Loading" : "Playing") : failed ? "Try again" : over ? " " : "Play"} /></div>
        <div class="stack g2" style={{ alignItems: "center" }}>
          <span class="listens" aria-hidden="true">{Array.from({ length: LISTENS }, (_, i) => <i key={i} data-on={i < listens ? "" : undefined} />)}</span>
          <p class="small muted num">{busy ? `Listen ${Math.min(listens + 1, LISTENS)} of ${LISTENS}` : `${heard} of ${LISTENS} listens finished${skipped ? `, ${skipped} skipped` : ""}`}</p>
        </div>
        {failed && fails > 1 && !over && <Button variant="quiet" small onClick={() => void (async () => { setBusy(true); await onSkip(); if (live.current) setBusy(false); })()}>Go on without this listen</Button>}
        {failed ? <p class="small rust" role="alert">The sound stopped. {snap.error ?? ""} This listen wasn't counted.{fails > 1 && " Close Mimi and open it again, or go on without this listen. Then you answer from what you heard."}</p> : <p class="muted measure" style={{ minHeight: "3em" }}>{unsaved ? "You heard it to the end, but that could not be saved. Press again to save it." : cut ? "The sound was interrupted. This listen wasn't counted, so start it again." : over ? skipped ? "The sound failed, so you heard less than the test plans. Mimi notes that beside the result." : "Answer from memory now." : "It plays to the end without a pause. Nothing is written on the screen."}</p>}
      </div>
    </TestFrame>
  );
}

function Ask({ n, total, q, options, order, right, leave, answer, next }: { n: number; total: number; q: string; options: string[]; /** How they are shown. Every index that is stored or compared is the authored one. */ order: number[]; right: number; leave(): void; answer(i: number): Promise<boolean>; next(): Promise<void> }) {
  const [pick, setPick] = useState<number | null>(null), go = useRef<HTMLDivElement>(null);
  const once = useOnce();
  useEffect(() => { if (pick !== null) go.current?.querySelector("button")?.focus({ preventScroll: true }); }, [pick]);
  const choose = (i: number) => once(async () => { if (pick !== null) return; if (await answer(i)) { setPick(i); feedback.answer(i === right); } });
  return (
    <TestFrame title="New dialogue" count={`${n + 1} of ${total}`} done={n + (pick === null ? 0 : 1)} total={total} leave={leave}
      footer={pick !== null && <div ref={go}><Button onClick={() => { if (n + 1 === total) keepKeyboard(); void once(next); }}>{n + 1 === total ? "Go on to the lines" : "Next question"}</Button></div>}>
      <Talk who={someone(n)} mood={pick === null ? "ask" : pick === right ? "right" : "wrong"}><h1 class="h2">{q}</h1></Talk>
      <div class="choices" role="group" aria-label={q}>
        {order.map((i) => <Choice key={i} disabled={pick !== null} tone={pick === null ? undefined : i !== pick ? "dim" : i === right ? "right" : "wrong"} onPress={() => void choose(i)}>{options[i]}</Choice>)}
      </div>
      {pick === null ? <p class="small muted">If you don't know, choose your best guess.</p> : <Verdict right={pick === right} n={n}>{pick !== right && <p class="small muted">You see the right answers after the last test.</p>}</Verdict>}
    </TestFrame>
  );
}
