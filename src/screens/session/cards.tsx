import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { meaningOptions } from "../../lib/choices.ts";
import { checkEntry, checkHeard, type checkReading } from "../../lib/answer.ts";
import { finalKana, hasKanji } from "../../lib/kana.ts";
import { checkMissing, missingWord } from "../../lib/missing.ts";
import { blockRemaining } from "../../lib/session.ts";
import { audio } from "../../platform/audio.ts";
import type { Card, Entry, Step } from "../../types.ts";
import { sayer, speaker, Talk, verdict } from "../../ui/Buddy.tsx";
import { Icon } from "../../ui/icons.tsx";
import { feedback } from "../../ui/feedback.ts";
import type { Mood } from "../../ui/Person.tsx";
import { WordPicture } from "../../ui/Picture.tsx";
import { AiMark, Button, Ja, PlayButton, useOnce } from "../../ui/ui.tsx";
import { keepKeyboard, press, useClip, useFocusOn, useKit, useTake, type Clip } from "./hooks.ts";
import { KanaField } from "./KanaField.tsx";
import { AudioTrouble, Dock, Frame, Meaning, Meanings, MicTrouble, Mixed, Moras, RecordButton, WrongButton } from "./parts.tsx";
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
  const active = app.progress.active;
  /** Called in the tap that leaves this card. The next one may start with a field. */
  const ahead = () => {
    const [list, at] = step.phase === "review" ? [active?.reviews, active?.reviewPos] : step.phase === "new" ? [active?.fresh, active?.freshPos] : [active?.misses, active?.reaskPos];
    if (list && at !== undefined && /:(ear|eye)$/.test(list[at + 1] ?? "")) keepKeyboard();
  };
  const reasked = () => app.actions.event({ e: "reasked", cardId: card.id });
  return {
    again,
    /** How the answer before a reload was marked. The card comes back answered. */ before: step.graded ? app.progress.reviews.findLast((r) => r.cardId === card.id)?.grade === "good" : null,
    frame: { block: BLOCK[step.phase], sub: <>{BY_CARD[card.type]} · {step.index + 1} of {step.total}</>, left: active ? blockRemaining(active) : null },
    /** Mimi marks the answer, once per showing, and the card stays on screen. A repeat at the end of the session changes no schedule. Resolves to false when nothing was stored: then nothing may be shown. */
    mark: async (right: boolean, info: { ms: number; replays: number; typed?: string }) => again || app.actions.grade(card.id, right ? "good" : "again", info, false),
    next: () => once(() => (ahead(), again ? reasked() : app.actions.next(card.id))),
    skip: () => once(() => (again ? reasked() : app.actions.event({ e: "cardGone", cardId: card.id }))),
  };
}
/** Alternates between the two recorded voices, so the word is learned and not one recording of it. */
const useWordAudio = (entry: Entry, cardId: string) => {
  const { app } = useKit();
  return useState(() => { const v = entry.audio.word; return v[app.progress.reviews.filter((r) => r.cardId === cardId).length % Math.max(1, v.length)] ?? ""; })[0];
};
const OnceMore = () => <p class="once-more cap">Once more. This does not change the schedule.</p>;
const target = (entry: Entry, card: Card) => ({ ref: `entry/${entry.id}`, label: `${entry.written} (${card.type})`, cardId: card.id });

/* ───────── Ear: a sound, typed as heard, then its meaning ───────── */
/** Typing trains and checks the ear. Only the chosen meaning counts for the schedule. A repeat at the end of the session asks for both again and counts for nothing. */
function EarCard(p: P) {
  const { entry, card, step } = p, c = useCard(p), { app, announce } = useKit(), reading = entry.readings[0]!, once = useOnce();
  const sound = useWordAudio(entry, card.id), clip = useClip([sound], { auto: !step.graded }), who = speaker(sound);
  const [at, setAt] = useState<"type" | "recall" | "shown">(step.graded ? "shown" : "type");
  /** null when the learner could not tell. */ const [heard, setHeard] = useState<ReturnType<typeof checkHeard> | null>(null), [hint, setHint] = useState("");
  const [options] = useState(() => meaningOptions(app.course, entry, `${card.id}.${app.progress.reviews.length}`));
  const [answer, setAnswer] = useState<{ right: boolean; chosen?: string; /** "I don't know". */ gaveUp?: boolean } | null>(c.before === null ? null : { right: c.before });
  const head = useFocusOn<HTMLHeadingElement>(at);
  const ready = clip.heard > 0;
  const info = () => ({ ms: clip.firstEnd.current ? performance.now() - clip.firstEnd.current : 0, replays: Math.max(0, clip.starts - 2), typed: heard?.typed ?? "" });
  const skip = clip.failed && !ready && <Button variant="secondary" block onClick={() => void c.skip()}>Skip this one without a grade</Button>;

  /** Shows what was said and plays it again, so the correction is heard and not only read. */
  const compare = (r: ReturnType<typeof checkHeard> | null) => { setHeard(r); setHint(""); setAt("recall"); announce(r ? r.message : `It was ${reading}.`); feedback.answer(!!r?.correct); void clip.play(); };
  const submit = (raw: string) => {
    const text = finalKana(raw);
    if (!ready) return setHint("Listen to the word first.");
    if (!text) return setHint("Type what you heard. Part of it is fine.");
    if (hasKanji(text)) return setHint("Use kana, not kanji. Type how the word sounds.");
    compare(checkHeard(text, reading));
  };
  const choose = (e: Entry | null) => once(async () => {
    if (!ready) return;
    const right = e?.id === entry.id;
    if (!(await c.mark(right, info()))) return;
    setAnswer({ right, chosen: e?.meaning, gaveUp: !e }); setAt("shown");
    announce(right ? "Right." : `Not this time. It means ${entry.meaning}.`); feedback.answer(right); void clip.play();
  });

  if (at === "type") return (
    <Frame {...c.frame} class="typing by-ear" footer={skip || undefined}>
      {c.again && <OnceMore />}
      <h1 class="vh" tabIndex={-1}>What did you hear?</h1>
      <SoundTalk clip={clip} who={who}><p class="lead">Type what you hear.</p></SoundTalk>
      {clip.failed && <AudioTrouble error={clip.error} />}
      <KanaField label="Type what you hear" asked hint={hint} resetKey={0} submitLabel="Check" onSubmit={submit} />
      <Button variant="quiet" small class="cant" aria-disabled={!ready} onClick={() => { if (ready) compare(null); }}>I can’t tell</Button>
    </Frame>
  );
  if (at === "recall") return (
    <Frame {...c.frame} class="meaning-step" footer={skip || undefined}>
      {c.again && <OnceMore />}
      <div class="correction reveal">
        {heard ? <Moras marks={heard.marks} typed={heard.typed} /> : <p class="moras"><span lang="ja">{reading}</span></p>}
        {!heard ? <p class="rust"><Icon name="cross" /> You couldn't tell the sounds. This is how it sounds.</p>
          : heard.correct && heard.message === "Right." ? <p class="verdict pine"><Icon name="check" /><span>You heard every sound.</span></p>
          : <p class={heard.correct ? "small muted" : "rust"}><Mixed text={heard.message} /></p>}
      </div>
      <SoundTalk clip={clip} who={who} mood={heard?.correct ? "ask" : "wrong"}><h1 class="h2" tabIndex={-1} ref={head}>What does it mean?</h1></SoundTalk>
      {clip.failed && <AudioTrouble error={clip.error} />}
      <Meanings options={options} disabled={!ready} onPick={(e) => void choose(e)} />
    </Frame>
  );
  return (
    <Frame {...c.frame} class="revealed" footer={<Dock clip={clip} right={<Button onClick={() => void c.next()}>Continue</Button>} />}>
      <div class="reveal-page reveal">
        {c.again && <OnceMore />}
        {answer && <Talk who={who} right={answer.right} title={answer.gaveUp ? "Here’s what it means." : verdict(answer.right, step.index, false)}>{!answer.right && <p class="small">{answer.chosen ? <>You chose “{answer.chosen}”.</> : "It comes back soon."}</p>}</Talk>}
        <Meaning entry={entry} headRef={head} />
        <WrongButton target={target(entry, card)} />
      </div>
    </Frame>
  );
}
/** Somebody says the word. The control is in the bubble, with a question beside it if there is one. */
export function SoundTalk({ clip, who, mood, children }: { clip: Clip; who: string; mood?: Mood; children?: ComponentChildren }) {
  return <Talk who={who} mood={mood} busy={clip.state === "playing"}><div class="say-it"><PlayButton size="md" state={clip.state} played={clip.starts > 0} onPress={press(clip)} />{children}</div></Talk>;
}

/* ───────── Eye: a word in kanji, typed in kana ───────── */
function EyeCard(p: P) {
  const { entry, card } = p, c = useCard(p), { announce } = useKit();
  const sound = useWordAudio(entry, card.id), clip = useClip([sound]), who = speaker(sound);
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
    if (tries === 0 && !(await c.mark(r.correct, { ms: performance.now() - t0.current, replays: 0, typed }))) return false;
    setResult(r); setTries((n) => n + 1);
    announce(r.message); feedback.answer(r.correct);
    void clip.play();
    if (r.correct) setDone(true);
    return true;
  });

  if (!done) return (
    <Frame {...c.frame} class="typing">
      {c.again && <OnceMore />}
      <h1 class="vh" tabIndex={-1}>Type the reading</h1>
      <Talk who={who} mood={result ? "wrong" : "ask"}><p class="eye-word target big"><span lang="ja">{entry.written}</span></p></Talk>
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
    <Frame {...c.frame} class="revealed" footer={<Dock clip={clip} right={<Button onClick={() => void c.next()}>Continue</Button>} />}>
      <div class="reveal-page reveal">
        {c.again && <OnceMore />}
        {result?.correct ? <Talk who={who} right title={tries > 1 ? "Right this time." : verdict(true, p.step.index, false)}><p class="small"><b lang="ja">{result.typed}</b> is how it sounds.</p></Talk>
          : (result || c.before !== null) && <Talk who={who} right={c.before ?? false} title={verdict(c.before ?? false, p.step.index)}>{!c.before && <p class="small">It comes back soon.</p>}</Talk>}
        <Meaning entry={entry} headRef={head} />
        <WrongButton target={target(entry, card)} />
      </div>
    </Frame>
  );
}

/* ───────── Say: a situation, said aloud, then its word typed into the model sentence ───────── */
/** A phone without a connection cannot judge speech. So the learner says it, and what Mimi marks is the word itself, typed where it belongs. */
function SayCard(p: P) {
  const { entry, card, step } = p, c = useCard(p), { app, announce } = useKit(), once = useOnce();
  const model = entry.say ?? entry.example, gap = missingWord(entry, model), who = sayer(app.course, model.audio);
  const clip = useClip([model.audio]), take = useTake(app);
  const [at, setAt] = useState<"say" | "type" | "shown">(step.graded ? "shown" : "say"), [hint, setHint] = useState("");
  const [answer, setAnswer] = useState<{ right: boolean; typed?: string; note?: string } | null>(c.before === null ? null : { right: c.before });
  const t0 = useRef(performance.now()), head = useFocusOn<HTMLHeadingElement>(at);
  const send = (typed: string) => once(async () => {
    const r = checkMissing(typed, entry, gap.sound);
    if (!(await c.mark(r.correct, { ms: performance.now() - t0.current, replays: 0, typed: r.typed }))) return;
    setAnswer({ right: r.correct, typed: r.typed, note: r.correct && !r.form ? undefined : typed ? r.message : undefined }); setAt("shown");
    announce(r.correct ? r.message : `Not this time. The word is ${gap.sound}.`); feedback.answer(r.correct); void clip.play();
  });
  const submit = (raw: string) => {
    const text = finalKana(raw);
    if (!text) return setHint("Type the missing word, in kana or romaji.");
    if (hasKanji(text)) return setHint("Use kana, not kanji. Type how the word sounds.");
    return send(text);
  };

  if (at === "say") return (
    <Frame {...c.frame} class="saying" footer={<Button aria-disabled={take.state === "asking"} onClick={async () => { keepKeyboard(); await take.stop(); setAt("type"); }}>I’ve said it</Button>}>
      {c.again && <OnceMore />}
      <div class="stack g3 situation">
        <p class="cap faint">Say it aloud in Japanese</p>
        <Talk who={who} mood="ask"><h1 class="h2" tabIndex={-1} ref={head}>{entry.context}</h1></Talk>
        <p class="row muted"><WordPicture id={entry.id} /><span>Use the word for <b class="ink">{entry.meaning}</b>.</span></p>
      </div>
      <div class="say-stage"><RecordButton take={take} label="Record yourself (optional)" /></div>
      <MicTrouble take={take} />
    </Frame>
  );
  if (at === "type") return (
    <Frame {...c.frame} class="typing by-ear">
      {c.again && <OnceMore />}
      <Talk who={who} mood="ask">
        <h1 class="vh" tabIndex={-1}>Type the missing word</h1>
        <p class="ja-m gap-line"><Ja segs={gap.before} view="ruby" /><span class="gap empty"><span class="vh">gap</span></span><Ja segs={gap.after} view="ruby" /></p>
        <p class="small muted">{model.en}</p>
      </Talk>
      <KanaField label="Which word did you use here?" hint={hint} resetKey={0} submitLabel="Check" onSubmit={submit} />
      <Button variant="quiet" small class="cant" onClick={() => void send("")}>I don't know</Button>
    </Frame>
  );
  return (
    <Frame {...c.frame} class="revealed" footer={<Button onClick={() => void c.next()}>Continue</Button>}>
      <div class="reveal-page reveal">
        {c.again && <OnceMore />}
        {answer && <Talk who={who} right={answer.right} title={answer.typed === "" ? "Here’s the word." : verdict(answer.right, step.index, false)}>{answer.note ? <p class="small">{!answer.right && <>You typed <span lang="ja">{answer.typed}</span>. </>}<Mixed text={answer.note} /></p> : !answer.right && <p class="small">It comes back soon.</p>}</Talk>}
        <div class="answer">
          <p class="muted">{model.en}</p>
          <h1 class="ja-xl" tabIndex={-1} ref={head}><Ja segs={gap.before} view="ruby" /><mark class="gap"><Ja segs={gap.word} view="ruby" /></mark><Ja segs={gap.after} view="ruby" /></h1>
          <AiMark origin={model.origin} />
        </div>
        {clip.failed && <AudioTrouble error={clip.error} />}
        <Compare clip={clip} take={take} />
        <MicTrouble take={take} />
        <WrongButton target={target(entry, card)} />
      </div>
    </Frame>
  );
}
