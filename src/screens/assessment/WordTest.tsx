import { useEffect, useRef, useState } from "preact/hooks";
import { checkHeard } from "../../lib/answer.ts";
import { audio } from "../../platform/audio.ts";
import { WordPicture } from "../../ui/Picture.tsx";
import { Icon } from "../../ui/icons.tsx";
import { Button, Ja, PlayButton, useAudio, useOnce } from "../../ui/ui.tsx";
import { keepKeyboard } from "../session/hooks.ts";
import { Mixed, Moras } from "../session/parts.tsx";
import { HearAndType } from "./HearAndType.tsx";
import { TestFrame, Intro, type TestProps } from "./AssessmentScreen.tsx";
import { FinishEmpty } from "./FinishEmpty.tsx";

/** Type the word as heard, then recall its meaning. Only the meaning is the result. `typed` is kept beside it.
 *  choices: 0 "I don't know it", 1 missed after the reveal, 2 got it. */
export function WordTest({ app, a, save, finish, leave }: TestProps) {
  const [on, setOn] = useState(false);
  const total = a.order.length, done = a.order.filter((x) => x in a.results).length;
  if (!total) return <FinishEmpty title="No words to check" text="No words were met in sessions 1 to 7, so this part has nothing to test." finish={() => finish()} leave={leave} />;
  if (!on) return (
    <Intro a={a} title="Word check" unit="word" resume={done} leave={leave} onStart={() => { keepKeyboard(); setOn(true); }} rules={[
      "You hear one word at a time. Nothing is written on the screen.",
      "Type what you hear, in kana or romaji. Then decide if you know the meaning.",
      "If you do, press Reveal and check yourself honestly. You also see which sounds you missed.",
      <>If you don't, press “I don't know it”. The answer stays hidden, because you will learn the word later.</>,
    ]} />
  );
  const id = a.order.find((x) => !(x in a.results));
  if (!id) return null;
  return <Item key={id} app={app} id={id} n={done} total={total} leave={leave} answer={(code, typed) => {
    const patch = { results: { ...a.results, [id]: code === 2 }, choices: { ...a.choices, [id]: code }, ...(typed === null ? {} : { typed: { ...a.typed, [id]: typed } }) };
    return done + 1 === total ? finish(patch) : save(patch);
  }} />;
}

function Item({ app, id, n, total, leave, answer }: { app: TestProps["app"]; id: string; n: number; total: number; leave(): void; answer(code: 0 | 1 | 2, typed: string | null): Promise<boolean> }) {
  const entry = app.course.entries.find((e) => e.id === id);
  const sound = entry?.audio.word[0] ?? "";
  const { snap, stateOf } = useAudio();
  const [heard, setHeard] = useState(false);
  const [open, setOpen] = useState(false);
  /** null until something was typed. "" means "I can't tell". */
  const [typed, setTyped] = useState<string | null>(null);
  const once = useOnce();
  const openedAt = useRef(0);
  /** Reveal and Got it share a place, so a double tap on Reveal must not grade. */
  const mark = (code: 1 | 2) => { if (performance.now() - openedAt.current > 350) { if (n + 1 < total) keepKeyboard(); void once(() => answer(code, typed)); } };
  const top = useRef<HTMLParagraphElement>(null);
  const play = () => { void audio.unlock(); void audio.play(sound).then((r) => r === "ended" && setHeard(true)); };
  useEffect(() => { if (entry) play(); }, []);
  useEffect(() => { if (open) top.current?.focus({ preventScroll: true }); }, [open]);
  const state = stateOf(sound);
  // A word removed by a content update cannot be tested. It counts as nothing learned, never as correct.
  if (!entry) return <FinishEmpty title="This word was removed" text="It is no longer part of the course. Go on to the next one." finish={() => answer(0, null)} leave={leave} />;
  if (typed === null) return (
    <TestFrame class="typing by-ear" title="Word check" count={`${n + 1} of ${total}`} done={n} total={total} leave={leave}>
      <HearAndType state={state} heard={heard} error={snap.error} onPlay={play} onType={(text) => { setTyped(text); void audio.play(sound); }} />
    </TestFrame>
  );
  const check = checkHeard(typed, entry.readings[0]!);
  return (
    <TestFrame title="Word check" count={`${n + 1} of ${total}`} done={n} total={total} leave={leave} footer={open
      ? <div class="grade-row"><Button variant="secondary" onClick={() => mark(1)}>Missed</Button><Button onClick={() => mark(2)}>Got it</Button></div>
      : <div class="grade-row"><Button variant="secondary" disabled={!heard} onClick={() => { if (n + 1 < total) keepKeyboard(); void once(() => answer(0, typed)); }}>I don't know it</Button><Button disabled={!heard} onClick={() => { openedAt.current = performance.now(); setOpen(true); }}>Reveal</Button></div>}>
      <div class="stage">
        <PlayButton size={open ? "md" : "lg"} state={state} played={heard} onPress={play} />
        {!open && <div class="ask">{state === "error"
          ? <p class="small rust" role="alert">The sound could not be played. {snap.error ?? "Try again."} Nothing was marked.</p>
          : <><h1 class="lead" style={{ fontWeight: 400 }}>Do you know what it means?</h1>{typed && <p class="small muted">You typed <span lang="ja" class="ink">{typed}</span></p>}</>}</div>}
        {open && (
          <div class="answer reveal">
            <WordPicture id={entry.id} />
            <p class="h1" tabIndex={-1} ref={top}>{entry.meaning}</p>
            <p class="target"><Ja segs={entry.segs} view="ruby" /></p>
            {typed !== "" && <div class="correction">{check.correct ? <p class="verdict pine"><Icon name="check" /><span>You heard every sound.</span></p> : <><Moras marks={check.marks} typed={typed} /><p class="rust"><Mixed text={check.message} /></p></>}</div>}
          </div>
        )}
      </div>
    </TestFrame>
  );
}
