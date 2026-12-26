import type { ComponentChildren } from "preact";
import type { App, TodayState } from "../../app/contract.ts";
import type { AssessmentId, BlockName } from "../../types.ts";
import { completedCount } from "../../lib/journey.ts";
import { diffDays } from "../../lib/days.ts";
import { PILOT_DAYS, pilotStart } from "../../lib/measures.ts";
import { cardRows, heardRow, pairRow, type TallyRow } from "../../lib/tally.ts";
import { audio } from "../../platform/audio.ts";
import { Icon } from "../../ui/icons.tsx";
import { Journey } from "../../ui/Journey.tsx";
import { Button, Screen, plural, useOnce } from "../../ui/ui.tsx";
import { PaperArt } from "../install/art.tsx";
import { Roleplay } from "../session/Roleplay.tsx";
import { Tally } from "../session/Tally.tsx";
import { BackupNudge } from "./BackupNudge.tsx";
import { Hero } from "./Hero.tsx";
import { BASE_IN_APP, FINAL_TESTS, TESTS, finished, longDay, started } from "./shared.tsx";
import { TestList } from "./TestList.tsx";
import { Timeline, type Part } from "./Timeline.tsx";
import "../../styles/screens.css";

type Of<K extends TodayState["k"]> = Extract<TodayState, { k: K }>;

export function TodayScreen({ app }: { app: App }) {
  const t = app.today;
  if (t.k === "baseline") return <Baseline app={app} t={t} />;
  if (t.k === "final") return <Final app={app} t={t} />;
  if (t.k === "resume") return <Resume app={app} t={t} />;
  if (t.k === "done") return <Done app={app} t={t} />;
  return <Ready app={app} t={t} />;
}
const Page = ({ footer, children }: { footer?: ComponentChildren; children: ComponentChildren }) => <Screen class="with-tabs" footer={footer}>{children}</Screen>;

/** Only shown when there is something to know: a session needs its audio, and an update needs a restart. */
function OfflineLine({ app }: { app: App }) {
  const o = app.offline;
  if (o.status === "error" || o.status === "unsupported") return <p class="small rust" role="status">Some audio isn't stored yet, so a session may stop without a connection. Settings shows how to fix it.</p>;
  if (o.status !== "ready") return <><p class="small muted num" role="status">Storing audio for offline use, {o.total ? Math.floor((o.done / o.total) * 100) : 0}%.</p>{o.error && <p class="small muted">{o.error}</p>}</>;
  // Never in the middle of a session: closing Mimi then would only interrupt it.
  if (o.updateReady) return app.progress.active ? null : <p class="small muted" role="status">An update is ready. Close Mimi completely and open it again.</p>;
  return o.error ? <p class="small muted" role="status">{o.error}</p> : null;
}
/** The first tap also unlocks the sound, so the first word plays by itself. */
const withSound = <T,>(fn: () => T) => { void audio.unlock(); return fn(); };
const pilotFinished = (app: App) => finished(app.progress, "final-pairs") && finished(app.progress, "final-dialogue") && finished(app.progress, "final-audio");

function Ready({ app, t }: { app: App; t: Of<"ready"> }) {
  const once = useOnce();
  const over = pilotFinished(app);
  const again = completedCount(app.progress) >= app.course.dialogues.length * 2;
  const notes = [
    t.missedDays > 0 && `You were away for ${plural(t.missedDays, "day")}. Nothing was reset.`,
    t.lastWasPartial && "Last time ended early, so the same dialogue comes back.",
  ].filter((x) => typeof x === "string");
  const reviews = t.dueCount ? plural(t.dueCount, "review") : "No reviews";
  const fresh = t.newCount ? plural(t.newCount, "new prompt") : "no new prompts";
  return (
    <Page footer={<Button onClick={() => withSound(() => once(app.actions.startSession))}>Start session</Button>}>
      <Hero over={longDay(app.day)} title={`Session ${t.n}`} under={<p>{t.minutes.reduce((sum, m) => sum + m.minutes, 0)} minutes. Dialogue {t.dialogueNumber}{again ? " again" : ""}, {t.dialogueDay === "A" ? "first" : "second"} day.</p>} />
      <Journey done={completedCount(app.progress)} />
      <div class="load">
        <p>{reviews} and {fresh} today.</p>
        {t.newPausedReason && <p class="small muted">{t.newPausedReason}</p>}
        {notes.map((n) => <p key={n} class="small muted">{n}</p>)}
        <OfflineLine app={app} />
      </div>
      {over && <div class="note good small"><p>The 14-day pilot is finished and your second tests are saved. Sessions still work.</p><button type="button" class="link btn-quiet btn btn-small" style={{ paddingLeft: 0 }} onClick={() => app.actions.go("progress")}>See baseline and final</button></div>}
      <Timeline parts={t.minutes} />
      {t.n <= 2 && !finished(app.progress, "base-paper") && <PaperReminder app={app} />}
      <BackupNudge app={app} />
    </Page>
  );
}
function PaperReminder({ app }: { app: App }) {
  return (
    <div class="nudge"><p class="grow">The paper test is still open. It works best before you study much.</p><Button variant="quiet" small onClick={() => void app.actions.startAssessment("base-paper")}>Open</Button></div>
  );
}

const PLAN: { block: BlockName; label: string; minutes: number }[] = [
  { block: "reviews", label: "Reviews and ear practice", minutes: 9 }, { block: "new", label: "New prompts", minutes: 3 }, { block: "dialogue", label: "Dialogue", minutes: 10 },
  { block: "practice", label: "Ear or speaking task", minutes: 6 }, { block: "finish", label: "Finish", minutes: 2 },
];
function Resume({ app, t }: { app: App; t: Of<"resume"> }) {
  const once = useOnce();
  const at = PLAN.findIndex((p) => p.block === t.active.block);
  const parts: Part[] = PLAN.map((p, i) => ({ ...p, state: i < at ? "past" : i === at ? "now" : "next" }));
  return (
    <Page footer={<Button onClick={() => withSound(() => once(app.actions.startSession))}>Resume session</Button>}>
      <Hero over={longDay(app.day)} title={`Session ${t.active.n}`} under={<p>Paused with {plural(t.minutesLeft, "minute")} left.</p>} />
      <Journey done={completedCount(app.progress)} />
      <div class="load">
        <p>Everything you answered is saved.</p>
        <p class="small muted">Resume before 4 a.m. After that this session closes and a new one opens.</p>
        <OfflineLine app={app} />
      </div>
      <Timeline parts={parts} running />
    </Page>
  );
}

function Done({ app, t }: { app: App; t: Of<"done"> }) {
  const s = t.session;
  const minutes = Math.max(1, Math.round(s.blocks.reduce((a, b) => a + b.seconds, 0) / 60));
  const rows: TallyRow[] = [...cardRows(app.progress, s), ...heardRow(app.progress, app.course, s.id), ...(s.questions ? [{ name: "Dialogue questions", value: `${s.questions.correct} of ${s.questions.total}`, note: "right" }] : []), ...pairRow(app.progress, s.startedAt, s.endedAt)];
  const m = t.tomorrow, dialogue = app.course.dialogues.find((d) => d.id === s.dialogueId);
  const start = pilotStart(app.progress);
  const testsNext = start !== null && diffDays(start, s.date) + 1 >= PILOT_DAYS && !pilotFinished(app);
  return (
    <Page>
      <Hero over={longDay(app.day)} title={s.completed ? "Done" : "Saved"} under={<p>{s.completed ? `Session ${s.n} took ${plural(minutes, "minute")}.` : `Session ${s.n} ended early, after ${plural(minutes, "minute")}. Your answers count.`}</p>} />
      <Journey done={completedCount(app.progress)} />
      <section class="sect" aria-labelledby="tm">
        <h2 class="sect-h" id="tm">Tomorrow</h2>
        {testsNext ? <p class="measure">The 14 days are over. Next comes the second set of tests, about 25 minutes. They open at 4 a.m.</p> : <><dl class="facts">
          <div class="fact"><dt>Reviews</dt><dd class="val">{m.due}</dd></div>
          <div class="fact"><dt>New prompts, at most</dt><dd class="val">{m.fresh}</dd></div>
          <div class="fact"><dt>Time for these cards</dt><dd class="val">{m.minutes < 1 ? "Under 1 min" : `About ${Math.round(m.minutes)} min`}</dd></div>
        </dl>
        <p class="small muted measure">{s.completed ? "The whole session is still 30 minutes. The rest goes to the dialogue and an ear or speaking task." : "The same dialogue comes back, because it wasn't finished."} The next session opens at 4 a.m.</p></>}
      </section>
      <section class="sect" aria-labelledby="td">
        <h2 class="sect-h" id="td">Today</h2>
        <Tally rows={rows} />
      </section>
      {dialogue && s.dialogueCompleted && <Roleplay dialogue={dialogue} />}
      <OfflineLine app={app} />
      <BackupNudge app={app} />
    </Page>
  );
}

const verb = (app: App, id: AssessmentId) => `${started(app.progress, id) ? "Resume" : "Start"} the ${TESTS[id].name.toLowerCase()}`;

function Baseline({ app, t }: { app: App; t: Of<"baseline"> }) {
  const once = useOnce();
  const done = BASE_IN_APP.filter((id) => t.done.includes(id) || finished(app.progress, id));
  const next = BASE_IN_APP.find((id) => !done.includes(id));
  const paper = t.done.includes("base-paper") || finished(app.progress, "base-paper");
  const id = next ?? "base-paper";
  return (
    <Page footer={<Button onClick={() => withSound(() => once(() => app.actions.startAssessment(id)))}>{next ? verb(app, next) : "Open the paper test"}</Button>}>
      <div class="page-title"><p class="small muted">Before session 1</p><h1 class="h1">Find your starting point</h1><p class="muted measure">You take matching tests after the pilot. Comparing the two shows what the sessions changed.</p></div>
      <Journey done={0} />
      <section class="sect" aria-labelledby="inapp">
        <h2 class="h3" id="inapp">In the app</h2>
        <TestList ids={BASE_IN_APP} done={done} next={next} label="Tests in the app" />
        <p class="small muted">Stop whenever you like. Your place is saved.</p>
      </section>
      <section class="sheet-paper" aria-labelledby="paper">
        <div class="stack g1">
          <h2 class="h3" id="paper">On paper</h2>
          <p class="small muted">{paper ? "The official N5 sample test is done." : "The official N5 sample test, with a pen, at a table. You can do it another day, ideally before session 1."}</p>
        </div>
        <PaperArt />
        <div class="wide">{paper
          ? <span class="status pine" style={{ minHeight: "44px" }}><Icon name="check" class="i16" />Done</span>
          : <Button variant="secondary" small onClick={() => once(() => app.actions.startAssessment("base-paper"))}>How to do it</Button>}</div>
      </section>
      <OfflineLine app={app} />
    </Page>
  );
}
function Final({ app, t }: { app: App; t: Of<"final"> }) {
  const once = useOnce();
  const next = FINAL_TESTS.find((id) => !t.done.includes(id)) ?? t.next;
  const sessions = completedCount(app.progress);
  const start = pilotStart(app.progress);
  return (
    <Page footer={<Button onClick={() => withSound(() => once(() => app.actions.startAssessment(next)))}>{verb(app, next)}</Button>}>
      <Hero over={longDay(app.day)} title={`Day ${start === null ? 15 : diffDays(start, app.day) + 1}`} under={<p>{plural(sessions, "session")} completed.</p>} />
      <p class="muted measure">Take the second set of tests. They match the ones from before session 1, so answer the same way, without looking anything up.</p>
      <section class="sect" aria-labelledby="fin">
        <h2 class="h3" id="fin">About 25 minutes, in three parts</h2>
        <TestList ids={FINAL_TESTS} done={t.done} next={next} label="Second set of tests" />
        <p class="small muted">Stop whenever you like. Your place is saved. Sessions open again after the third part.</p>
      </section>
      <BackupNudge app={app} />
      <OfflineLine app={app} />
    </Page>
  );
}
