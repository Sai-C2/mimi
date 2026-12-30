import { lexicon, type Lexicon } from "../../lib/composer.ts";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { checkDictation } from "../../lib/answer.ts";
import { finalKana, hasKanji } from "../../lib/kana.ts";
import { trialPlan } from "../../lib/pairs.ts";
import { blockRemaining, dictationPool } from "../../lib/session.ts";
import { audio } from "../../platform/audio.ts";
import type { NewTrial } from "../../app/contract.ts";
import { pairAudio, type Contrast, type Pair, type Sentence, type Step } from "../../types.ts";
import { sayer, speaker, Talk, verdict } from "../../ui/Buddy.tsx";
import { Icon } from "../../ui/icons.tsx";
import { feedback } from "../../ui/feedback.ts";
import { AiMark, Button, Choice, Ja, Meter, PlayButton, useAudio, useOnce, type Tone } from "../../ui/ui.tsx";
import { keepKeyboard, press, useClip, useFocusOn, useKit } from "./hooks.ts";
import { KanaField } from "./KanaField.tsx";
import { AudioTrouble, Dock, Frame, Mixed, Moras, WrongButton } from "./parts.tsx";
import { Shadowing } from "./shadowing.tsx";

type PStep = Extract<Step, { k: "practice" }>;
export function PracticeView({ step }: { step: PStep }) {
  const { app } = useKit(), active = app.progress.active!, once = useOnce();
  const done = () => once(() => app.actions.event(step.phase === "ear2" ? { e: "fillDone" } : { e: "practiceDone" }));
  const p: TaskProps = { block: step.phase === "ear2" ? "Reviews" : "Practice", left: blockRemaining(active), dialogueId: step.dialogueId, done, phase: step.phase };
  if (step.kind === "pairs") return <Pairs {...p} />;
  if (step.kind === "dictation") return <Dictation {...p} />;
  return <PracticeShadow {...p} />;
}
type TaskProps = { block: string; left: number; dialogueId: string; done(): Promise<void>; phase: PStep["phase"] };
/* ───────── Minimal pairs ───────── */
const CONTRAST: Record<Contrast, { name: string; hint: string }> = {
  voicing: { name: "Voicing", hint: "As in か and が. Listen to the first moment of the sound." },
  long: { name: "Long vowels", hint: "A long vowel is held for a full extra beat." },
  sokuon: { name: "Small っ", hint: "A silent beat before the next sound." },
  nasal: { name: "The ん beat", hint: "ん takes a full beat of its own." },
  "ra-na": { name: "ら and な", hint: "ら taps the tongue once. な goes through the nose." },
};
/** Every item is answered. Closing the exercise is stored too, and when that fails the learner must see a way on instead of an empty screen. */
function Over({ block, left, done }: Pick<TaskProps, "block" | "left" | "done">) {
  const once = useOnce(), [stuck, setStuck] = useState(false);
  const go = async () => { await done(); setStuck(true); };
  useEffect(() => { void go(); }, []);
  if (!stuck) return null;
  return <Frame block={block} left={left} footer={<Button onClick={() => void once(go)}>Try again</Button>}><div class="stage"><h1 class="h2" tabIndex={-1}>Every answer is saved</h1><p class="muted measure">Mimi could not store that this exercise is finished. Try again to go on.</p></div></Frame>;
}
function Pairs({ block, left, done, phase }: TaskProps) {
  const { app } = useKit(), active = app.progress.active!;
  // Planned from the trials before this session, so answering does not reshuffle what is left.
  const plan = useMemo(() => trialPlan(app.progress.trials.filter((t) => t.at < active.startedAt), app.course, `${active.id}.${phase}`), []);
  /** The answered trial. Its position is already stored, but it stays on screen until Next. */ const [held, hold] = useState<number | null>(null);
  const at = held ?? Math.min(active.practicePos, plan.length);
  const t = plan[at], pair = t && app.course.pairs.find((p) => p.id === t.pairId);
  if (!t || !pair) return <Over {...{ block, left, done }} />;
  const soon = plan[at + 1];
  return <PairTrial key={at} {...{ block, left, pair }} side={t.side as "a" | "b"} voice={t.voice} n={at + 1} total={plan.length}
    preload={soon ? pairAudio(soon.pairId, soon.side, soon.voice) : undefined}
    save={(x) => { hold(at); return app.actions.trial({ ...x, id: `${active.id}/${phase}/${at}` }, at + 1); }}
    onNext={async () => { if (at + 1 >= plan.length) return done(); if (held === null) await app.actions.event({ e: "practicePos", pos: at + 1 }); hold(null); }} />;
}
function PairTrial({ block, left, pair, side, voice, n, total, preload, save, onNext }: { block: string; left: number; pair: Pair; side: "a" | "b"; voice: Parameters<typeof pairAudio>[2]; n: number; total: number; preload?: string; save(t: Omit<NewTrial, "id">): Promise<boolean>; onNext(): Promise<void> }) {
  const { announce } = useKit(), once = useOnce(), { stateOf } = useAudio();
  const clip = useClip([pairAudio(pair.id, side, voice)], { auto: true }), who = speaker(voice);
  /** `ms` is taken when it is chosen, so a second try to save it is not a slow answer. */ const [choice, setChoice] = useState<{ side: "a" | "b"; ms: number } | null>(null);
  const [state, setState] = useState<"open" | "stored" | "failed">("open"), picked = choice?.side ?? null;
  const head = useFocusOn<HTMLHeadingElement>(n), go = useRef<HTMLDivElement>(null);
  const ready = clip.heard > 0, answered = state === "stored", correct = picked === side;
  useEffect(() => { if (preload) void audio.preload([preload]); }, []);
  useEffect(() => { if (answered) go.current?.querySelector("button")?.focus({ preventScroll: true }); }, [answered]);
  /** No verdict before the answer is on disk. If that fails, the same answer can only be sent again. */
  const send = (c: { side: "a" | "b"; ms: number }) => once(async () => {
    setChoice(c);
    const right = c.side === side, ok = await save({ contrast: pair.contrast, pairId: pair.id, voice, side, correct: right, heldOut: false, ms: c.ms, task: "practice" });
    setState(ok ? "stored" : "failed");
    if (!ok) return announce("Your answer is not saved yet.");
    feedback.answer(right); announce(right ? "Correct." : `Not this one. You heard ${pair[side].kana}.`);
  });
  const choose = (s: "a" | "b") => { if (ready && !choice) void send({ side: s, ms: Math.max(0, Math.round(performance.now() - clip.firstEnd.current!)) }); };
  const tone = (s: "a" | "b"): Tone => (!answered ? undefined : s === side ? "right" : s === picked ? "wrong" : "dim");
  return (
    <Frame block={block} sub={`Minimal pairs · ${n} of ${total}`} left={left} class="pairs"
      footer={clip.failed && !ready ? <Button variant="secondary" block onClick={() => void once(onNext)}>Skip this one</Button>
        : state === "failed" ? <Button onClick={() => void send(choice!)}>Save my answer again</Button>
        : <div ref={go}><Button aria-disabled={!answered} class={answered ? "" : "waiting"} onClick={() => { if (answered) void once(onNext); }}>{n === total ? "Finish" : "Next"}</Button></div>}>
      <Meter value={(n - (answered ? 0 : 1)) / total} label={`${n - (answered ? 0 : 1)} of ${total} answered`} />
      <Talk who={who} busy={clip.state === "playing"} right={answered ? correct : undefined} mood={answered ? undefined : "ask"} title={<h1 tabIndex={-1} ref={head}>{answered ? verdict(correct, n) : "Which one did you hear?"}</h1>}>
        {answered && <p class="small"><b><Mixed text={CONTRAST[pair.contrast].name} />.</b> <Mixed text={CONTRAST[pair.contrast].hint} />{!pair.samePitch && " The melody of these two also differs."}</p>}
      </Talk>
      <div class="pair-play"><PlayButton size="md" state={clip.state} played={clip.starts > 0} onPress={press(clip)} /></div>
      {clip.failed && <AudioTrouble error={clip.error} />}
      <div class="choices two">
        {(["a", "b"] as const).map((s) => {
          const id = pairAudio(pair.id, s, voice), w = pair[s];
          // Once answered, each side plays its own word.
          return (
            <Choice key={s} tone={tone(s)} disabled={!ready || (!!choice && !answered)} label={answered ? `Play ${w.kana}, ${w.meaning}. ${s === side ? "This is what you heard." : "The other word."}` : undefined} onPress={() => (answered ? (void audio.unlock(), void audio.play(id)) : choose(s))}>
              <span lang="ja" class="pair-kana" style={{ "--n": [...w.kana].length }}>{w.kana}</span>
              <span class="pair-more">{answered && <>{w.written !== w.kana && <span lang="ja">{w.written} </span>}{w.meaning}</>}</span>
              <span class="pair-icon" data-on={stateOf(id) === "playing"}>{answered && <Icon name="wave" />}</span>
            </Choice>
          );
        })}
      </div>
      {state === "failed" && <p class="small rust" role="alert">You chose <span lang="ja">{pair[picked!].kana}</span>, but that is not saved yet.</p>}
      <div class="pair-tip">{answered && <><p class="cap faint">Tap a word to hear it.</p><WrongButton target={{ ref: `pair/${pair.id}`, label: `${pair.a.kana} / ${pair.b.kana}` }} /></>}</div>
    </Frame>
  );
}

/* ───────── Dictation ───────── */
function Dictation({ block, left, done, phase }: TaskProps) {
  const { app } = useKit(), active = app.progress.active!;
  const plan = useMemo(() => dictationPool(active, app.progress, app.course, phase), []);
  // Kanji are suggested only for a dialogue that was already read in kanji. In other sentences they would give a meaning away.
  const read = phase === "ear2" ? !!active.replayId : active.dialogueDone || active.dialogueDay === "B", words = useMemo(() => (read ? lexicon(app.course) : undefined), [read]);
  const at = Math.min(active.practicePos, plan.length);
  const s = plan[at];
  if (!s) return <Over {...{ block, left, done }} />;
  return <DictationItem key={at} block={block} left={left} s={s} words={words} n={at + 1} total={plan.length} preload={plan[at + 1]?.audio}
    onNext={() => (at + 1 >= plan.length ? done() : app.actions.event({ e: "practicePos", pos: at + 1 }))} />;
}
function DictationItem({ block, left, s, words, n, total, preload, onNext }: { block: string; left: number; s: Sentence; words?: Lexicon; n: number; total: number; preload?: string; onNext(): Promise<void> }) {
  const { app, announce } = useKit(), once = useOnce(), who = sayer(app.course, s.audio);
  const clip = useClip([s.audio], { auto: true });
  const [result, setResult] = useState<ReturnType<typeof checkDictation> | null>(null), [typed, setTyped] = useState(""), [hint, setHint] = useState("");
  const head = useFocusOn<HTMLHeadingElement>(!!result);
  useEffect(() => { if (preload) void audio.preload([preload]); }, []);
  const submit = (raw: string) => {
    const text = finalKana(raw);
    if (!text) return setHint("Type what you heard. Part of it is fine.");
    if (hasKanji(text)) return setHint("Use kana, not kanji.");
    const r = checkDictation(text, s.kana);
    setHint(""); setTyped(text); setResult(r); announce(r.message); feedback.answer(r.correct);
    void clip.play();
  };
  const frame = { block, sub: `Dictation · ${n} of ${total}`, left };
  if (!result) return (
    <Frame {...frame} class="typing dictation" footer={clip.failed ? <Button variant="secondary" block onClick={() => void once(onNext)}>Skip this one</Button> : undefined}>
      <h1 class="vh" tabIndex={-1} ref={head}>Type what you hear</h1>
      <Talk who={who} busy={clip.state === "playing"}><div class="say-it"><PlayButton size="md" state={clip.state} played={clip.starts > 0} onPress={press(clip)} /><p class="lead">Type what you hear.</p></div></Talk>
      {clip.failed && <AudioTrouble error={clip.error} />}
      <KanaField label="Type what you hear" asked hint={hint} resetKey={0} multiline words={words} submitLabel="Check" onSubmit={submit} />
    </Frame>
  );
  return (
    <Frame {...frame} class="revealed" footer={<Dock clip={clip} right={<Button onClick={() => { if (n < total) keepKeyboard(); void once(onNext); }}>{n === total ? "Finish" : "Next sentence"}</Button>} />}>
      <div class="reveal-page reveal">
        <div class="stack g3">
          <Talk who={who} right={result.correct} title={<h1 tabIndex={-1} ref={head}>{result.correct ? result.message.startsWith("Close") ? "Close enough" : "Every sound is right" : <><span class="num">{result.right} of {result.total}</span> sounds right</>}</h1>} />
          <div class="correction plain"><Moras marks={result.marks} typed={typed} />{!result.correct && <p><Mixed text={result.message} /></p>}{result.correct && result.marks.some((m) => m.kind === "spelling") && <p class="small muted"><Mixed text={result.message} /></p>}</div>
        </div>
        <hr class="rule" />
        <div class="answer">
          <p class="gloss small-gloss">{s.en}</p>
          <p class="ja-xl"><Ja segs={s.segs} view="ruby" /></p>
          <AiMark origin={s.origin} />
        </div>
        <WrongButton target={{ ref: s.audio, label: s.ja, after: () => void once(onNext) }} />
      </div>
    </Frame>
  );
}

/* ───────── Shadowing as practice ───────── */
function PracticeShadow({ block, left, done, dialogueId }: TaskProps) {
  const { app } = useKit(), d = app.course.dialogues.find((x) => x.id === dialogueId);
  if (!d) return null;
  return <Shadowing block={block} sub="Shadowing" left={left} lines={d.lines} dialogue={d} at={app.progress.active!.shadowLine} doneLabel="Finish practice"
    onLine={(index) => void app.actions.event({ e: "shadowLine", index })} onDone={() => void done()} />;
}
