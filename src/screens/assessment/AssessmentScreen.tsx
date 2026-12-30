import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { App, NewTrial } from "../../app/contract.ts";
import { audio } from "../../platform/audio.ts";
import type { Assessment, AssessmentId, Dialogue } from "../../types.ts";
import { Talk } from "../../ui/Buddy.tsx";
import { Icon } from "../../ui/icons.tsx";
import { Party } from "../../ui/Party.tsx";
import { Button, IconButton, Meter, Screen, plural, useOnce } from "../../ui/ui.tsx";
import { skippedNote } from "../../lib/measures.ts";
import { Script } from "../session/parts.tsx";
import { BASE_IN_APP, FINAL_TESTS, TESTS, finished } from "../today/shared.tsx";
import { FinishEmpty } from "./FinishEmpty.tsx";
import { TestList } from "../today/TestList.tsx";
import { DialogueTest } from "./DialogueTest.tsx";
import { PairTest } from "./PairTest.tsx";
import { PaperTest } from "./PaperTest.tsx";
import { WordTest } from "./WordTest.tsx";
import "../../styles/screens.css";

export type TestProps = {
  app: App; a: Assessment;
  /** Writes the whole record. On false nothing was stored: the same item stays on screen and can be answered again. */ save(patch: Partial<Assessment>, trial?: NewTrial): Promise<boolean>;
  finish(patch?: Partial<Assessment>): Promise<boolean>;
  leave(): void;
};

export function AssessmentScreen({ app }: { app: App }) {
  // Always the stored record, so the screen can never run ahead of what is saved.
  const rec = app.progress.assessments.find((x) => x.id === app.assessmentId);
  useEffect(() => () => audio.stop(), []);
  const save = (patch: Partial<Assessment>, trial?: NewTrial) => app.actions.saveAssessment({ ...rec!, ...patch }, trial);
  const leave = () => { audio.stop(); app.actions.go("today"); };
  if (!rec) return <Screen footer={<Button onClick={leave}>Back to Today</Button>}><h1 class="h1">This test isn't open</h1></Screen>;
  const p: TestProps = { app, a: rec, save, finish: (patch) => save({ ...patch, finishedAt: new Date().toISOString() }), leave };
  if (rec.finishedAt && rec.id !== "base-paper") return <Finished {...p} />;
  if (rec.id === "base-paper") return <PaperTest {...p} />;
  if (rec.id.endsWith("audio")) return <WordTest {...p} />;
  if (rec.id.endsWith("pairs")) return <PairTest {...p} />;
  return <DialogueTest {...p} />;
}

/**
 * One item at a time. An answer is stored at once and then stays on screen with its verdict until `next`, so a reload can never offer it again.
 * After the last one, `next` closes the test. If the app was closed before that, every item is answered and `over` is true.
 */
export function useItems({ a, save, finish }: TestProps) {
  const [held, hold] = useState<string | null>(null);
  const open = a.order.filter((x) => !(x in a.results)), now = useRef({ a, finish });
  now.current = { a, finish };
  return {
    key: held ?? open[0], done: a.order.length - open.length - (held !== null && held in a.results ? 1 : 0), over: held === null && !open.length,
    keep: async (key: string, patch: Partial<Assessment>, trial?: NewTrial) => { hold(key); const ok = await save(patch, trial); if (!ok) hold(null); return ok; },
    /** `more`: another part follows, so the test does not end here. */
    next: async (more = false) => { const { a, finish } = now.current; if (!more && a.order.every((x) => x in a.results)) await finish(); hold(null); },
  };
}
/** Every answer is stored, and only the end of the test is not. */
export const LastStep = ({ finish, leave }: Pick<TestProps, "finish" | "leave">) => <FinishEmpty title="Every answer is saved" text="Close the test to see your result." finish={() => finish()} leave={leave} />;

/** Header with the way out and the position. The tab bar is never shown during a test. */
export function TestFrame({ title, count, done, total, leave, footer, children, class: c }: { title: string; count?: string; done?: number; total?: number; leave(): void; footer?: ComponentChildren; children: ComponentChildren; class?: string }) {
  return (
    <Screen class={c} left={<IconButton icon="close" label="Leave the test. Your place is saved" onClick={leave} />} title={<span class="muted">{title}</span>} right={count && <span class="head-note num">{count}</span>} footer={footer}>
      {total ? <Meter value={(done ?? 0) / total} label={`${title} progress`} /> : null}
      {children}
    </Screen>
  );
}

/** Shown each time a test opens. The tap on Start also unlocks the audio. */
export function Intro({ a, title, rules, resume, unit, total = a.order.length, onStart, leave }: { a: Assessment; title: string; rules: ComponentChildren[]; /** items already finished */ resume: number; unit: string; total?: number; onStart(): void; leave(): void }) {
  const minutes = TESTS[a.id].minutes;
  return (
    <Screen left={<IconButton icon="close" label="Back to Today" onClick={leave} />} footer={<Button onClick={() => { void audio.unlock(); onStart(); }}>{resume ? `Resume at ${unit} ${Math.min(resume + 1, total)}` : "Start"}</Button>}>
      <div class="page-title"><p class="small muted">{a.id.startsWith("final") ? "Second set of tests" : "Baseline"}</p><h1 class="h1">{title}</h1><Talk who="Mimi" mood="right"><p>{resume ? "Welcome back! Your answers are all here." : "I'll tell you each time if you got it right."}</p></Talk><p class="muted num">{resume ? `${resume} of ${total} finished.` : `${plural(total, unit)}, about ${plural(minutes, "minute")}.`}</p></div>
      <ul class="rows">{rules.map((r, i) => <li key={i}>{r}</li>)}</ul>
    </Screen>
  );
}

const nextTest = (app: App, id: AssessmentId) => (id.startsWith("base") ? BASE_IN_APP : FINAL_TESTS).find((x) => x !== id && !finished(app.progress, x));
const score = (a: Assessment | undefined) => (a?.finishedAt ? { right: Object.values(a.results).filter(Boolean).length, total: a.order.length } : null);

/** After the tests nothing has to stay secret: the second set has another dialogue. */
function Conversation({ d, a }: { d: Dialogue; a: Assessment }) {
  useEffect(() => { void audio.preload(d.lines.map((l) => l.audio)); }, []);
  return (
    <>
      <section class="sect" aria-labelledby="t-q"><h2 class="sect-h" id="t-q">The questions</h2>
        <ul class="rows">{d.questions.map((q, i) => <li key={i} class="credit"><p>{q.q}</p><p class="small pine"><Icon name="check" /> {q.options[q.answer]}</p>{!a.results[i] && <p class="small rust"><Icon name="cross" /> {a.choices?.[i] === undefined ? "You missed this one." : `You chose “${q.options[a.choices[i]!]}”.`}</p>}</li>)}</ul></section>
      <section class="sect" aria-labelledby="t-s"><h2 class="sect-h" id="t-s">What was said</h2><Script d={d} view="ruby" english current={-1} /></section>
    </>
  );
}
const SCORE: Partial<Record<AssessmentId, string>> = {
  "base-audio": "Words you understood by ear. A low number is normal here: Mimi teaches you the others.",
  "base-pairs": "Sound pairs you told apart. Guessing alone gives about half.",
  "base-dialogue": "Questions you answered right after two listens.",
};
function Finished({ app, a, leave }: TestProps) {
  const once = useOnce();
  const next = nextTest(app, a.id);
  const final = a.id.startsWith("final");
  const baseline = useMemo(() => score(app.progress.assessments.find((x) => x.id === a.id.replace("final", "base"))), []);
  const mine = score(a);
  // Its text holds words of the word check, so it waits until the last test of the set is over.
  const talk = next ? undefined : app.progress.assessments.find((x) => x.id === (final ? "final-dialogue" : "base-dialogue"));
  return (
    <Screen footer={next
      ? <><Button onClick={() => { void audio.unlock(); void once(() => app.actions.startAssessment(next)); }}>Next: {TESTS[next].name.toLowerCase()}</Button><Button variant="quiet" block onClick={leave}>Back to Today</Button></>
      : <><Button onClick={leave}>Back to Today</Button>{final && <Button variant="quiet" block onClick={() => app.actions.go("progress")}>See all results</Button>}</>}>
      <Party />
      <div class="page-title">
        <p class="small muted">{TESTS[a.id].name}</p>
        <h1 class="h1">{final || next ? "Finished and saved" : "The tests in the app are finished"}</h1>
        {!final && <p class="muted measure">{a.id === "base-dialogue" && talk
          ? "Below is the whole conversation. You see it only here, so take your time. Day 15 uses a new one."
          : "Your result is also in Progress, next to an empty place for the second test."}{next ? "" : " Session 1 can start whenever you like."}</p>}
      </div>
      {!final && mine && mine.total > 0 && <div class="sect"><p class="big-num">{mine.right}<small class="muted"> of {mine.total}</small></p><p class="muted measure">{skippedNote(a) ? "Questions you answered right." : SCORE[a.id]}</p>{skippedNote(a) && <p class="small rust">{skippedNote(a)}</p>}</div>}
      {talk && <Conversation d={final ? app.course.tests.b : app.course.tests.a} a={talk} />}
      {!final && <TestList ids={BASE_IN_APP} done={BASE_IN_APP.filter((x) => x === a.id || finished(app.progress, x))} next={next} label="Tests in the app" />}
      {final && mine && (a.id === "final-audio"
        ? <div class="sect"><p class="big-num">{mine.right}<small class="muted"> of {mine.total}</small></p><p class="muted measure">{mine.total ? "Words from sessions 1 to 7 that you understood by ear today. The target is 80%." : "No words were met in sessions 1 to 7, so there was nothing to check."}</p></div>
        : <div class="sect">
            <table class="tbl"><caption class="vh">{TESTS[a.id].name}, baseline and final</caption>
              <thead><tr><th scope="col"><span class="vh">Test</span></th><th scope="col">Correct</th><th scope="col">Share</th></tr></thead>
              <tbody>{[["Before session 1", baseline] as const, ["Today", mine] as const].map(([l, s]) => <tr key={l}><th scope="row">{l}</th>{s && s.total ? <><td>{s.right} <span class="of">of {s.total}</span></td><td>{Math.round((s.right / s.total) * 100)}%</td></> : <td class="none" colSpan={2}>Not taken</td>}</tr>)}</tbody>
            </table>
            <p class="small muted measure">{a.id === "final-pairs" ? "With 160 trials, chance alone can move this by about 10 points." : "Ten questions give a rough signal. One or two answers either way can be luck."}</p>
            {[a, app.progress.assessments.find((x) => x.id === a.id.replace("final", "base"))].map((x) => skippedNote(x) && <p key={x!.id} class="small rust">{TESTS[x!.id].name}, {x === a ? "today" : "before session 1"}: {skippedNote(x)}</p>)}
          </div>)}
    </Screen>
  );
}
