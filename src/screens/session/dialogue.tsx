import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { optionOrder } from "../../lib/options.ts";
import { blockRemaining } from "../../lib/session.ts";
import type { Dialogue, Gap, GrammarNote, Step, Token } from "../../types.ts";
import { sayer, someone, Talk } from "../../ui/Buddy.tsx";
import { feedback } from "../../ui/feedback.ts";
import { Scene } from "../../ui/Scene.tsx";
import { Button, Choice, clock, Ja, PlayButton, SayButton, useOnce, AiMark, type JaView, type Tone } from "../../ui/ui.tsx";
import { press, useClip, useFocusOn, useKit } from "./hooks.ts";
import { AudioTrouble, Dock, Frame, Mixed, Script, Toggle, Turns, Verdict, WordSheet, WrongButton } from "./parts.tsx";
import { Shadowing } from "./shadowing.tsx";

type DStep = Extract<Step, { k: "dialogue" }>;
export function DialogueStepView({ step }: { step: DStep }) {
  const { app } = useKit();
  const d = app.course.dialogues.find((x) => x.id === step.dialogueId), active = app.progress.active;
  const once = useOnce();
  const next = () => once(() => app.actions.event({ e: "dialogueStep", from: step.step }));
  if (!d || !active) return null;
  const left = blockRemaining(active);
  const p = { d, left, next };
  switch (step.step) {
    case "listen1": return <Listening key="l1" {...p} nth={1} of={step.day === "A" ? 2 : 1} />;
    case "listen2": return <Listening key="l2" {...p} nth={2} of={2} />;
    case "questions": return <Questions {...p} />;
    case "kana": return <Reading key="read" {...p} step="kana" />;
    case "listen3": return <Reading key="read" {...p} step="listen3" />;
    case "kanji": return <Reading key="kanji" {...p} step="kanji" />;
    case "gaps": return <Gaps {...p} />;
    case "shadow": return (
      <Shadowing block="Dialogue" left={left} lines={d.lines} dialogue={d} at={active.shadowLine} doneLabel="Finish the dialogue"
        onLine={(index) => void app.actions.event({ e: "shadowLine", index })} onDone={next} />
    );
  }
}
type P = { d: Dialogue; left: number; next(): Promise<void> };

/* ───────── Listening without any text ───────── */
function Listening({ d, left, next, nth, of }: P & { nth: number; of: number }) {
  const last = nth === of;
  // The first of two listens leads straight to the second. The last one waits for the learner.
  const clip = useClip(d.lines.map((l) => l.audio), { onEnded: () => { if (!last) void next(); } });
  const head = useFocusOn<HTMLHeadingElement>(nth);
  const heard = clip.heard > 0;
  return (
    <Frame block="Dialogue" over="Extra time" sub={`Listen ${nth} of ${of}`} left={left} center class="listening"
      footer={clip.failed && !heard ? <Button variant="secondary" block onClick={() => void next()}>Go on without this listen</Button>
        : last ? <Button aria-disabled={!heard} class={heard ? "" : "waiting"} onClick={() => heard && void next()}>{of === 1 ? "Fill the gaps" : `Answer ${d.questions.length} questions`}</Button>
        : <p class="small muted foot-note">No text yet. Two listens, then {d.questions.length} questions.</p>}>
      <Scene id={d.id} />
      {of > 1 && <p class="count" aria-label={`Listen ${nth} of ${of}`}>{Array.from({ length: of }, (_, i) => <span key={i} data-on={i < nth - 1 || heard} data-now={i === nth - 1}>{i + 1}</span>)}</p>}
      <div class="ear-stage"><PlayButton state={clip.state} played={heard || clip.starts > 0} onPress={press(clip)} /></div>
      <div class="stack g3 prompt">
        <h1 class="h2" tabIndex={-1} ref={head}>{d.setting}</h1>
        <p class="muted">{nth === 1 ? (of === 1 ? "You have met these two before. Listen once." : "Just listen. Catch what you can.") : "Now listen for who does what."}</p>
      </div>
      <Turns d={d} index={heard && clip.index < 0 ? d.lines.length : clip.index} />
      {clip.failed && <AudioTrouble error={clip.error} />}
    </Frame>
  );
}

/* ───────── Questions, one at a time ───────── */
/** The first unanswered item, but an answer stays on screen until the learner moves on. */
function useOneByOne(answers: (number | null)[], total: number) {
  const firstOpen = () => { const i = Array.from({ length: total }, (_, k) => answers[k] ?? null).findIndex((x) => x === null); return i < 0 ? total - 1 : i; };
  const [at, setAt] = useState(firstOpen);
  return { at, answer: answers[at] ?? null, isLast: at >= total - 1, forward: () => setAt((x) => Math.min(total - 1, x + 1)) };
}
/** One mark for the whole text. */
const DialogueMark = ({ d }: { d: Dialogue }) => <AiMark origin={d.lines.some((l) => l.origin === "ai") ? "ai" : "other"} />;
const tone = (i: number, picked: number | null, right: number): Tone => (picked === null ? undefined : i === right ? "right" : i === picked ? "wrong" : "dim");

function Questions({ d, left, next }: P) {
  const { app, announce } = useKit();
  const one = useOneByOne(app.progress.active!.answers, d.questions.length), q = d.questions[one.at];
  const head = useFocusOn<HTMLHeadingElement>(one.at), go = useRef<HTMLDivElement>(null);
  const picked = one.answer;
  const choose = (choice: number) => {
    feedback.answer(choice === q.answer);
    announce(choice === q.answer ? "Correct." : `Not this one. The answer is ${q.options[q.answer]}.`);
    void app.actions.event({ e: "answer", index: one.at, choice });
  };
  useEffect(() => { if (picked !== null) go.current?.querySelector("button")?.focus({ preventScroll: true }); }, [picked === null]);
  return (
    <Frame block="Dialogue" over="Extra time" sub={`Question ${one.at + 1} of ${d.questions.length}`} left={left} class="asking"
      footer={picked === null ? undefined : <div ref={go}><Button onClick={() => (one.isLast ? void next() : one.forward())}>{one.isLast ? "See it in kana" : "Next question"}</Button></div>}>
      <Talk who={someone(one.at)} mood={picked === null ? "ask" : picked === q.answer ? "right" : "wrong"}><h1 class="h2" tabIndex={-1} ref={head}>{q.q}</h1></Talk>
      <div class="choices">{optionOrder(`${d.id}/${one.at}`, q.options.length).map((i) => <Choice key={`${one.at}.${i}`} tone={tone(i, picked, q.answer)} disabled={picked !== null} onPress={() => choose(i)}>{q.options[i]}</Choice>)}</div>
      {picked !== null && <>
        <Verdict key={one.at} right={picked === q.answer} n={one.at}><p><span class="small muted">You heard </span><Mixed text={q.why} /></p></Verdict>
        <div class="origin"><DialogueMark d={d} /><WrongButton target={{ ref: `question/${d.id}/${one.at}`, label: q.q }} /></div>
      </>}
    </Frame>
  );
}

/* ───────── The text: kana, then the same with sound, then kanji and notes ───────── */
function Reading({ d, left, next, step }: P & { step: "kana" | "listen3" | "kanji" }) {
  const clip = useClip(d.lines.map((l) => l.audio));
  const [english, setEnglish] = useState(false), [word, setWord] = useState<Token | null>(null);
  const head = useFocusOn<HTMLHeadingElement>(step), once = useOnce();
  const heard = clip.heard > 0, view: JaView = step === "kanji" ? "ruby" : "kana";
  // Entering the third listen starts it in the same tap.
  const listen = () => once(async () => { press(clip)(); await next(); });
  const footer =
    step === "kana" ? <Button icon="wave" onClick={() => void listen()}>Listen again with the text</Button>
    : step === "listen3" ? <Dock clip={clip} right={<Button aria-disabled={!heard && !clip.failed} class={heard || clip.failed ? "" : "waiting"} onClick={() => (heard || clip.failed) && void next()}>Show kanji and notes</Button>} />
    : <Dock clip={clip} right={<Button onClick={() => void next()}>Finish the dialogue</Button>} />;
  return (
    <Frame block="Dialogue" over="Extra time" sub={step === "kana" ? "Kana" : step === "listen3" ? "Listen with kana" : "Kanji and notes"} left={left} footer={footer}>
      <Scene id={d.id} small />
      <div class="row top text-head">
        <div class="stack g1 grow">
          <h1 class="h2" tabIndex={-1} ref={head}>{step === "kana" ? "What they said" : step === "listen3" ? "Follow along" : "Now with kanji"}</h1>
          <p class="small muted">{step === "kana" ? "Play any line you missed." : step === "listen3" ? "Match each sound to its line." : "Tap a word to see its meaning."}</p>
        </div>
        <Toggle on={english} onChange={setEnglish}>English</Toggle>
      </div>
      {clip.failed && <AudioTrouble error={clip.error} />}
      <Script d={d} view={view} english={english} current={clip.index} onWord={step === "kanji" ? setWord : undefined} />
      <DialogueMark d={d} />
      {step === "kanji" && <>{d.grammar && <Grammar g={d.grammar} />}<WrongButton target={{ ref: `dialogue/${d.id}`, label: d.title }} /></>}
      {word && <WordSheet token={word} onClose={() => setWord(null)} />}
    </Frame>
  );
}
function Grammar({ g }: { g: GrammarNote }) {
  return (
    <section class="grammar" aria-labelledby="grammar-title">
      <div class="stack g2"><p class="cap faint">Grammar</p><h2 class="h2" id="grammar-title"><Mixed text={g.title} /></h2></div>
      <div class="stack g3">{g.body.map((b, i) => <p key={i}><Mixed text={b} /></p>)}</div>
      <ul class="stack g4">{g.examples.map((s, i) => <li key={i} class="row top"><div class="grow"><p class="ja-m"><Ja segs={s.segs} view="ruby" /></p><p class="small muted">{s.en}</p></div><SayButton id={s.audio} label={`Play example ${i + 1}`} /></li>)}</ul>
      <div class="note warn"><p class="h3">If you think in Chinese</p><p><Mixed text={g.trap} han="zh-Hans" /></p></div>
      <p class="cap faint">Source: <a class="src" href={g.sourceUrl} target="_blank" rel="noopener noreferrer">{g.source}</a></p>
    </section>
  );
}

/* ───────── Gaps, with the full sentence after answering ───────── */
function Gaps({ d, left, next }: P) {
  const { app, announce } = useKit();
  const one = useOneByOne(app.progress.active!.gapAnswers, d.gaps.length), g = d.gaps[one.at], picked = one.answer;
  const clip = useClip([g.full.audio]);
  const head = useFocusOn<HTMLHeadingElement>(one.at), go = useRef<HTMLDivElement>(null);
  const choose = (choice: number) => {
    announce(choice === g.answer ? "Correct." : `Not this one. The answer is ${g.options[g.answer]}.`);
    feedback.answer(choice === g.answer); press(clip)();
    void app.actions.event({ e: "gap", index: one.at, choice });
  };
  useEffect(() => { if (picked !== null) go.current?.querySelector<HTMLElement>(".btn")?.focus({ preventScroll: true }); }, [picked === null]);
  return (
    <Frame block="Dialogue" over="Extra time" sub={`Gap ${one.at + 1} of ${d.gaps.length}`} left={left} class="asking"
      footer={picked === null ? undefined : <div ref={go}><Dock clip={clip} right={<Button onClick={() => { if (one.isLast) void next(); else { clip.stop(); one.forward(); } }}>{one.isLast ? "Shadow the lines" : "Next gap"}</Button>} /></div>}>
      <div class="stack g3">
        <p class="muted">{g.full.en}</p>
        <h1 class="ja-xl gap-line" tabIndex={-1} ref={head}><GapLine g={g} filled={picked !== null} /></h1>
        <AiMark origin={g.full.origin} />
      </div>
      <div class="choices gap-choices">
        {g.options.map((o, i) => (
          <Choice key={`${one.at}.${i}`} tone={tone(i, picked, g.answer)} disabled={picked !== null} onPress={() => choose(i)}>
            <span lang="ja" class="ja-m">{g.optionReadings[i] && g.optionReadings[i] !== o ? <ruby>{o}<rt>{g.optionReadings[i]}</rt></ruby> : o}</span>
          </Choice>
        ))}
      </div>
      {picked !== null && <>
        <Verdict key={one.at} right={picked === g.answer} who={sayer(app.course, g.full.audio)} n={one.at}><p><Mixed text={g.why} /></p></Verdict>
        <WrongButton target={{ ref: `gap/${d.id}/${one.at}`, label: g.full.ja }} />
      </>}
      {clip.failed && <AudioTrouble error={clip.error} />}
    </Frame>
  );
}
function GapLine({ g, filled }: { g: Gap; filled: boolean }) {
  return (
    <>
      <Ja segs={g.before} view="ruby" />
      {filled ? <mark class="gap" lang="ja">{g.options[g.answer]}</mark> : <span class="gap empty"><span class="vh">gap</span></span>}
      <Ja segs={g.after} view="ruby" />
    </>
  );
}

/* ───────── Free listening ───────── */
/** Steps are done, the protected ten minutes are not. */
export function StayView({ step }: { step: Extract<Step, { k: "stay" }> }) {
  const { app } = useKit(), once = useOnce();
  const d = app.course.dialogues.find((x) => x.id === step.dialogueId);
  if (!d) return null;
  const ready = step.remainingMs <= 0;
  return (
    <FreeListening d={d} block="Dialogue" sub="Free listening" left={null} title="Listen freely"
      note={ready ? "Your ten minutes are done. Go on when you like." : "The dialogue keeps its full ten minutes. Try it once with your eyes closed."}
      go={<Button aria-disabled={!ready} class={ready ? "" : "waiting"} onClick={() => { if (ready) void once(() => app.actions.event({ e: "leaveDialogue" })); }}>{ready ? "Continue" : <span class="num">Continue in {clock(step.remainingMs)}</span>}</Button>} />
  );
}
/** An earlier dialogue, when the reviews leave time for it. */
export function ReplayView({ step }: { step: Extract<Step, { k: "replay" }> }) {
  const { app } = useKit(), once = useOnce();
  const d = app.course.dialogues.find((x) => x.id === step.dialogueId), active = app.progress.active;
  if (!d || !active) return null;
  return (
    <FreeListening d={d} block="Reviews" sub="An earlier dialogue" left={blockRemaining(active)} title={d.title} note={d.setting}
      go={<Button onClick={() => void once(() => app.actions.event({ e: "fillDone" }))}>Go on</Button>} />
  );
}
function FreeListening({ d, block, sub, left, title, note, go }: { d: Dialogue; block: string; sub: string; left: number | null; title: string; note: string; go?: ComponentChildren }) {
  const clip = useClip(d.lines.map((l) => l.audio));
  const [text, setText] = useState(false), [english, setEnglish] = useState(false), [word, setWord] = useState<Token | null>(null);
  const head = useFocusOn<HTMLHeadingElement>("free");
  const heading = <div class="stack g2 prompt"><h1 class="h2" tabIndex={-1} ref={head}>{title}</h1><p class="muted">{note}</p></div>;
  const toggles = <div class="row wrap chips"><Toggle on={text} onChange={setText}>Text</Toggle>{text && <Toggle on={english} onChange={setEnglish}>English</Toggle>}</div>;
  if (!text) return (
    <Frame block={block} sub={sub} left={left} center class="listening" footer={go}>
      <div class="ear-stage"><PlayButton state={clip.state} played={clip.starts > 0} onPress={press(clip)} /></div>
      {heading}
      <Turns d={d} index={clip.index} />
      {toggles}
      {clip.failed && <AudioTrouble error={clip.error} />}
    </Frame>
  );
  return (
    <Frame block={block} sub={sub} left={left} footer={<Dock clip={clip} right={go} />}>
      <div class="stack g4">{heading}{toggles}</div>
      {clip.failed && <AudioTrouble error={clip.error} />}
      <Script d={d} view="ruby" english={english} current={clip.index} onWord={setWord} />
      <DialogueMark d={d} />
      {word && <WordSheet token={word} onClose={() => setWord(null)} />}
    </Frame>
  );
}
