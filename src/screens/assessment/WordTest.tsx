import { useEffect, useRef, useState } from "preact/hooks";
import { checkHeard } from "../../lib/answer.ts";
import { meaningOptions } from "../../lib/choices.ts";
import { audio } from "../../platform/audio.ts";
import type { Entry } from "../../types.ts";
import { speaker, Talk, verdict } from "../../ui/Buddy.tsx";
import { feedback } from "../../ui/feedback.ts";
import { Icon } from "../../ui/icons.tsx";
import { Picture } from "../../ui/Picture.tsx";
import { WORD_PICTURES } from "../../ui/pictures.ts";
import { Button, PlayButton, useAudio, useOnce } from "../../ui/ui.tsx";
import { keepKeyboard } from "../session/hooks.ts";
import { Meanings, Mixed } from "../session/parts.tsx";
import { HearAndType } from "./HearAndType.tsx";
import { Intro, LastStep, TestFrame, useItems, type TestProps } from "./AssessmentScreen.tsx";
import { FinishEmpty } from "./FinishEmpty.tsx";

/** Type the word as heard, then choose its meaning. Mimi marks both. Only the meaning is the result. `typed` is kept beside it.
 *  It is stored before its verdict shows. A word with `typed` and no result is not answered yet: it comes back at its meaning.
 *  A missed word is marked, but its meaning is not shown: it will be taught later, or counts again on day 15.
 *  choices: 0 "I don't know", 1 another meaning, 2 the right one. Before 28 December 2026 the learner marked 1 and 2 after a reveal. */
export function WordTest(props: TestProps) {
  const { app, a, save, finish, leave } = props, items = useItems(props);
  const [on, setOn] = useState(false);
  const total = a.order.length, id = items.key;
  if (!total) return <FinishEmpty title="No words to check" text="No words were met in sessions 1 to 7, so this part has nothing to test." finish={() => finish()} leave={leave} />;
  if (items.over || !id) return <LastStep finish={finish} leave={leave} />;
  if (!on) return (
    <Intro a={a} title="Word check" unit="word" resume={items.done} leave={leave} onStart={() => { if (a.typed?.[id] === undefined) keepKeyboard(); setOn(true); }} rules={[
      "You hear one word at a time. Type what you hear, in kana or romaji.",
      "Then choose what it means. If you don't know, say so. That is better than a guess.",
      a.id === "base-audio" ? "When you miss a word, its meaning stays hidden. You will learn it in a session." : "When you miss a word, its meaning stays hidden. The word stays in your reviews.",
    ]} />
  );
  return <Item key={id} app={app} id={id} n={items.done} total={total} first={a.id === "base-audio"} leave={leave} next={() => items.next()} before={a.typed?.[id]} type={(text) => save({ typed: { ...a.typed, [id]: text } })}
    answer={(code, typed) => items.keep(id, { results: { ...a.results, [id]: code === 2 }, choices: { ...a.choices, [id]: code }, ...(typed === null ? {} : { typed: { ...a.typed, [id]: typed } }) })} />;
}

function Item({ app, id, n, total, first, before, leave, type, answer, next }: { app: TestProps["app"]; id: string; n: number; total: number; /** Day 0: the words are taught afterwards. */ first: boolean; /** Typed before Mimi was closed. */ before?: string; leave(): void; type(text: string): Promise<boolean>; answer(code: 0 | 1 | 2, typed: string | null): Promise<boolean>; next(): Promise<void> }) {
  const entry = app.course.entries.find((e) => e.id === id);
  const sound = entry?.audio.word[0] ?? "", who = speaker(sound);
  const { snap, stateOf } = useAudio();
  const [heard, setHeard] = useState(false);
  /** null until something was typed and stored. "" means "I can't tell". */
  const [typed, setTyped] = useState<string | null>(before ?? null);
  const [options] = useState(() => (entry ? meaningOptions(app.course, entry, first ? "day0" : "day15") : []));
  /** undefined until chosen, null for "I don't know". */
  const [picked, setPicked] = useState<Entry | null | undefined>(undefined);
  const once = useOnce(), top = useRef<HTMLDivElement>(null), go = useRef<HTMLDivElement>(null);
  const play = () => { void audio.unlock(); void audio.play(sound).then((r) => r === "ended" && setHeard(true)); };
  useEffect(() => { if (entry) play(); }, []);
  useEffect(() => { if (typed !== null) top.current?.focus({ preventScroll: true }); }, [typed === null]);
  useEffect(() => { if (picked !== undefined) go.current?.querySelector("button")?.focus({ preventScroll: true }); }, [picked === undefined]);
  const state = stateOf(sound);
  // A word removed by a content update cannot be tested. It counts as nothing learned, never as correct.
  if (!entry) return <FinishEmpty title="This word was removed" text="It is no longer part of the course. Go on to the next one." finish={async () => { if (await answer(0, null)) await next(); }} leave={leave} />;
  const check = typed ? checkHeard(typed, entry.readings[0]!) : null;
  const send = (text: string) => once(async () => {
    if (!(await type(text))) return;
    setTyped(text); feedback.answer(!!text && checkHeard(text, entry.readings[0]!).correct); void audio.play(sound);
  });
  if (typed === null) return (
    <TestFrame class="typing by-ear" title="Word check" count={`${n + 1} of ${total}`} done={n} total={total} leave={leave}>
      <HearAndType state={state} heard={heard} error={snap.error} who={who} onPlay={play} onType={(text) => void send(text)} />
    </TestFrame>
  );
  const done = picked !== undefined, right = picked?.id === id;
  const choose = (e: Entry | null) => once(async () => {
    if (done) return;
    // Not stored: nothing is shown, and the word can be answered again.
    if (!(await answer(e === null ? 0 : e.id === id ? 2 : 1, typed))) return;
    setPicked(e);
    feedback.answer(e?.id === id);
  });
  return (
    <TestFrame class="meaning-step" title="Word check" count={`${n + 1} of ${total}`} done={n + (done ? 1 : 0)} total={total} leave={leave}
      footer={done && <div ref={go}><Button onClick={() => { if (n + 1 < total) keepKeyboard(); void once(next); }}>{n + 1 === total ? "See the result" : "Next word"}</Button></div>}>
      <p class={`typed-mark ${check?.correct ? "pine" : "rust"}`}>
        {check ? <><Icon name={check.correct ? "check" : "cross"} /><span>You typed <b lang="ja">{typed}</b>. {check.correct ? check.message.startsWith("Close") ? <Mixed text={check.message} /> : "That's what was said." : "That's not quite what was said."}</span></> : <><Icon name="cross" /><span>You couldn't tell the sounds. That is a miss for hearing, not for the meaning.</span></>}
      </p>
      <Talk who={who} busy={state === "playing"} right={done ? right : undefined} mood={done ? undefined : "ask"}>
        <div class="say-it" tabIndex={-1} ref={top}><PlayButton size="md" state={state} played={heard} onPress={play} />
          <div class="grow" role="status"><h1 class="h2">{!done ? "What does it mean?" : picked ? verdict(right, n, false) : "No problem."}</h1>
            {done && right && first && check?.correct !== true && <p class="small">You'll still practise how it sounds.</p>}
            {done && !right && <p class="small">{!picked && <><Icon name="cross" /> This counts as a miss. </>}{first ? "You'll learn this word in a session." : "This word stays in your reviews."}</p>}</div>
          {done && right && WORD_PICTURES[id] && <Picture name={WORD_PICTURES[id]} size={48} />}</div>
      </Talk>
      {state === "error" && <p class="small rust" role="alert">The sound could not be played. {snap.error ?? "Try again."}</p>}
      <Meanings options={options} picked={picked} right={right} onPick={(e) => void choose(e)} />
    </TestFrame>
  );
}
