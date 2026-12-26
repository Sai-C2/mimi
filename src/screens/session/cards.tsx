import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { checkEntry, checkHeard, type checkReading } from "../../lib/answer.ts";
import { finalKana, hasKanji } from "../../lib/kana.ts";
import { blockRemaining } from "../../lib/session.ts";
import { audio } from "../../platform/audio.ts";
import type { Card, Entry, Grade, Step } from "../../types.ts";
import { Icon } from "../../ui/icons.tsx";
import { feedback } from "../../ui/feedback.ts";
import { WordPicture } from "../../ui/Picture.tsx";
import { AiMark, Button, Ja, PlayButton, useOnce } from "../../ui/ui.tsx";
import { keepKeyboard, press, useClip, useFocusOn, useGlide, useKit, useTake, type Clip } from "./hooks.ts";
import { KanaField } from "./KanaField.tsx";
import { AudioTrouble, Dock, Frame, Meaning, MicTrouble, Mixed, Moras, RecordButton, WrongButton } from "./parts.tsx";
import { Compare } from "./shadowing.tsx";

type CardStep = Extract<Step, { k: "card" }>;
type P = { step: CardStep; card: Card; entry: Entry };

const BLOCK = { review: "Reviews", new: "New prompts", reask: "Finish" } as const;
const BY_CARD = { ear: "Listen", eye: "Read", say: "Say" } as const;

export function CardStepView({ step }: { step: CardStep }) {
  const { app } = useKit();
  const card = app.progress.cards.find((c) => c.id === step.cardId);
  const entry = card && app.course.entries.find((e) => e.id === card.entryId);
  // A card whose word left the course can never be answered, so it steps aside without a grade.
  useEffect(() => { if (!entry) void app.actions.event({ e: "cardGone", cardId: step.cardId }); }, [step.cardId, !entry]);
  if (!card || !entry) return null;
  const p = { step, card, entry };
  return card.type === "ear" ? <EarCard {...p} /> : card.type === "eye" ? <EyeCard {...p} /> : <SayCard {...p} />;
}

function useCard({ step, card }: P) {
  const { app } = useKit();
  const once = useOnce(), again = step.phase === "reask";
  const [busy, setBusy] = useState(false);
  const active = app.progress.active;
  /** Called in the tap that leaves this card. The next one may start with a field. */
  const ahead = () => {
    const [list, at] = step.phase === "review" ? [active?.reviews, active?.reviewPos] : step.phase === "new" ? [active?.fresh, active?.freshPos] : [];
    if (list && at !== undefined && /:(ear|eye)$/.test(list[at + 1] ?? "")) keepKeyboard();
  };
  return {
    again, busy, ahead,
    frame: { block: BLOCK[step.phase], sub: <>{BY_CARD[card.type]} · {step.index + 1} of {step.total}</>, left: active ? blockRemaining(active) : null },
    /** One grade per showing. A repeat at the end of the session changes no schedule. */
    grade: (g: Grade, info: { ms: number; replays: number; typed?: string }) => once(async () => {
      setBusy(true); ahead(); feedback.answer(g === "good", true);
      try { await (again ? app.actions.event({ e: "reasked", cardId: card.id }) : app.actions.grade(card.id, g, info)); } finally { setBusy(false); }
    }),
    skip: () => once(() => app.actions.event(again ? { e: "reasked", cardId: card.id } : { e: "cardGone", cardId: card.id })),
  };
}
/** Alternates between the two recorded voices, so the word is learned and not one recording of it. */
const useWordAudio = (entry: Entry, cardId: string) => {
  const { app } = useKit();
  return useState(() => { const v = entry.audio.word; return v[app.progress.reviews.filter((r) => r.cardId === cardId).length % Math.max(1, v.length)] ?? ""; })[0];
};
const OnceMore = () => <p class="once-more cap">Once more. This does not change the schedule.</p>;
const Grades = ({ onGrade, busy, children }: { onGrade(g: Grade): void; busy: boolean; children?: ComponentChildren }) => (
  <div class={`dock ${children ? "three" : "two"}`}>
    <Button variant="secondary" class="grade" aria-disabled={busy} onClick={() => onGrade("again")}>Missed</Button>
    {children}
    <Button variant="secondary" class="grade" aria-disabled={busy} onClick={() => onGrade("good")}>Got it</Button>
  </div>
);
const target = (entry: Entry, card: Card) => ({ ref: `entry/${entry.id}`, label: `${entry.written} (${card.type})`, cardId: card.id });

/* ───────── Ear: a sound, typed as heard, then its meaning ───────── */
/** Typing trains and checks the ear. Only the meaning is graded. A repeat at the end of the session goes straight to the meaning. */
function EarCard(p: P) {
  const { entry, card } = p, c = useCard(p), { announce } = useKit(), reading = entry.readings[0]!;
  const clip = useClip([useWordAudio(entry, card.id)], { auto: true });
  const [at, setAt] = useState<"type" | "recall" | "shown">(c.again ? "recall" : "type");
  /** null when the learner could not tell. */ const [heard, setHeard] = useState<ReturnType<typeof checkHeard> | null>(null), [hint, setHint] = useState("");
  const glide = useGlide(), stage = useRef<HTMLDivElement>(null), head = useFocusOn<HTMLHeadingElement>(at);
  const ready = clip.heard > 0;
  const info = () => ({ ms: clip.firstEnd.current ? performance.now() - clip.firstEnd.current : 0, replays: Math.max(0, clip.starts - (c.again ? 1 : 2)), ...(c.again ? {} : { typed: heard?.typed ?? "" }) });
  const skip = clip.failed && !ready && <Button variant="secondary" block onClick={() => void c.skip()}>Skip this one without a grade</Button>;

  /** Shows what was said and plays it again, so the correction is heard and not only read. */
  const compare = (r: ReturnType<typeof checkHeard> | null) => { setHeard(r); setHint(""); setAt("recall"); announce(r ? r.message : `It was ${reading}.`); if (r) feedback.answer(r.correct); void clip.play(); };
  const submit = (raw: string) => {
    const text = finalKana(raw);
    if (!ready) return setHint("Listen to the word first.");
    if (!text) return setHint("Type what you heard. Part of it is fine.");
    if (hasKanji(text)) return setHint("Use kana, not kanji. Type how the word sounds.");
    compare(checkHeard(text, reading));
  };

  if (at === "type") return (
    <Frame {...c.frame} class="typing by-ear" footer={skip || undefined}>
      <h1 class="vh" tabIndex={-1}>What did you hear?</h1>
      <div class="pair-play"><PlayStage clip={clip} small /></div>
      {clip.failed && <AudioTrouble error={clip.error} />}
      <KanaField label="Type what you hear" hint={hint} resetKey={0} submitLabel="Check" onSubmit={submit} />
      <Button variant="quiet" small class="cant" aria-disabled={!ready} onClick={() => { if (ready) compare(null); }}>I can’t tell</Button>
    </Frame>
  );
  if (at === "recall") return (
    <Frame {...c.frame} center class="listening"
      footer={skip || <Button aria-disabled={!ready} class={ready ? "" : "waiting"} onClick={() => { if (!ready) return; glide.leave(stage.current); setAt("shown"); }}>Reveal meaning</Button>}>
      {c.again ? <OnceMore /> : (
        <div class="correction reveal">
          {heard ? <Moras marks={heard.marks} typed={heard.typed} /> : <p class="moras"><span lang="ja">{reading}</span></p>}
          {!heard ? <p class="muted">This is how it sounds.</p>
            : heard.correct && heard.message === "Right." ? <p class="verdict pine"><Icon name="check" /><span>You heard every sound.</span></p>
            : <p class={heard.correct ? "small muted" : "rust"}><Mixed text={heard.message} /></p>}
        </div>
      )}
      <div class="ear-stage" ref={stage}><PlayStage clip={clip} /></div>
      <h1 class="h2 prompt" tabIndex={-1} ref={head}>What does it mean?</h1>
      {clip.failed && <AudioTrouble error={clip.error} />}
    </Frame>
  );
  return (
    <Frame {...c.frame} class="revealed"
      footer={<Grades busy={c.busy} onGrade={(g) => void c.grade(g, info())}><div class="dock-play" ref={glide.to}><PlayStage clip={clip} small /></div></Grades>}>
      <div class="reveal-page reveal">
        {c.again && <OnceMore />}
        <Meaning entry={entry} headRef={head} />
        <WrongButton target={target(entry, card)} />
      </div>
    </Frame>
  );
}
const PlayStage = ({ clip, small }: { clip: Clip; small?: boolean }) => <PlayButton size={small ? "md" : "lg"} state={clip.state} played={clip.starts > 0} onPress={press(clip)} />;

/* ───────── Eye: a word in kanji, typed in kana ───────── */
function EyeCard(p: P) {
  const { entry, card } = p, c = useCard(p), { app, announce } = useKit();
  const clip = useClip([useWordAudio(entry, card.id)]);
  const [result, setResult] = useState<ReturnType<typeof checkReading> | null>(null);
  const [tries, setTries] = useState(0), [hint, setHint] = useState(""), [done, setDone] = useState(!!p.step.graded);
  const t0 = useRef(performance.now()), once = useOnce();
  const head = useFocusOn<HTMLHeadingElement>(done);

  const submit = (raw: string) => once(async () => {
    const typed = finalKana(raw);
    if (!typed) { setHint("Type how the word sounds, in kana or romaji."); return false; }
    if (hasKanji(typed)) { setHint("Use kana, not kanji. Type how the word sounds."); return false; }
    void audio.unlock();
    const r = checkEntry(typed, entry);
    setHint("");
    // Only the first answer is graded. Later tries are practice. If it was not stored it does not count, so nothing is shown and it can be sent again.
    if (tries === 0 && !c.again && !(await app.actions.grade(card.id, r.correct ? "good" : "again", { ms: performance.now() - t0.current, replays: 0, typed }, false))) return false;
    setResult(r); setTries((n) => n + 1);
    announce(r.message); feedback.answer(r.correct);
    void clip.play();
    if (r.correct) setDone(true);
    return true;
  });
  const next = () => once(() => (c.ahead(), c.again ? app.actions.event({ e: "reasked", cardId: card.id }) : app.actions.next(card.id)));

  if (!done) return (
    <Frame {...c.frame} class="typing">
      {c.again && <OnceMore />}
      <div class="eye-word">
        <h1 class="vh" tabIndex={-1}>Type the reading</h1>
        <p class="target big"><span lang="ja">{entry.written}</span></p>
      </div>
      {result && (
        <div class="correction">
          <Moras marks={result.marks} typed={result.typed} />
          <p class="rust"><Mixed text={result.message} /></p>
        </div>
      )}
      <KanaField label={result ? "Type it again" : "How does it sound?"} hint={hint} resetKey={tries} submitLabel={result ? "Check again" : "Check"} onSubmit={submit} />
      {result && (
        <div class="row between wrap">
          <Button variant="quiet" small icon="wave" onClick={press(clip)}>{clip.failed ? "Try the audio again" : "Hear it"}</Button>
          <Button variant="quiet" small onClick={() => setDone(true)}>Show the answer</Button>
        </div>
      )}
      {clip.failed && <AudioTrouble error={clip.error} />}
    </Frame>
  );
  return (
    <Frame {...c.frame} class="revealed" footer={<Dock clip={clip} right={<Button onClick={() => void next()}>Continue</Button>} />}>
      <div class="reveal-page reveal">
        {c.again && <OnceMore />}
        {result?.correct && <p class="verdict pine"><Icon name="check" /><span><b lang="ja">{result.typed}</b>{tries > 1 ? " is right this time." : " is right."}</span></p>}
        <Meaning entry={entry} headRef={head} />
        <WrongButton target={target(entry, card)} />
      </div>
    </Frame>
  );
}

/* ───────── Say: a situation, said aloud, then the model ───────── */
function SayCard(p: P) {
  const { entry, card } = p, c = useCard(p), { app } = useKit();
  const model = entry.say ?? entry.example;
  const clip = useClip([model.audio]), take = useTake(app);
  const [said, setSaid] = useState(false);
  const t0 = useRef(performance.now()), head = useFocusOn<HTMLHeadingElement>(said);
  const info = () => ({ ms: performance.now() - t0.current, replays: Math.max(0, clip.starts - 1) });

  if (!said) return (
    <Frame {...c.frame} class="saying" footer={<Button aria-disabled={take.state === "asking"} onClick={async () => { await take.stop(); setSaid(true); void clip.play(); }}>I’ve said it</Button>}>
      {c.again && <OnceMore />}
      <div class="stack g3 situation">
        <WordPicture id={entry.id} />
        <p class="cap faint">Say it aloud in Japanese</p>
        <h1 class="h1" tabIndex={-1} ref={head}>{entry.context}</h1>
        <p class="muted">Use the word for <b class="ink">{entry.meaning}</b>.</p>
      </div>
      <div class="say-stage"><RecordButton take={take} label="Record yourself (optional)" /></div>
      <MicTrouble take={take} />
    </Frame>
  );
  return (
    <Frame {...c.frame} class="revealed"
      footer={<Grades busy={c.busy} onGrade={(g) => void c.grade(g, info())} />}>
      <div class="reveal-page reveal">
        {c.again && <OnceMore />}
        <div class="answer">
          <p class="muted">{model.en}</p>
          <h1 class="ja-xl" tabIndex={-1} ref={head}><Ja segs={model.segs} view="ruby" /></h1>
          <AiMark origin={model.origin} />
        </div>
        {clip.failed && <AudioTrouble error={clip.error} />}
        <Compare clip={clip} take={take} />
        <MicTrouble take={take} />
        <p class="small muted">Got it means you said it without help, close enough to be understood.</p>
        <WrongButton target={target(entry, card)} />
      </div>
    </Frame>
  );
}
