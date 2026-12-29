import { useMemo } from "preact/hooks";
import type { App } from "../../app/contract.ts";
import { completedCount } from "../../lib/journey.ts";
import { evidence, skippedNote, typedLines, typedWords, type Measure, type Ratio, type SkillEvidence } from "../../lib/measures.ts";
import type { Slip } from "../../lib/answer.ts";
import type { Assessment, AssessmentId, Contrast } from "../../types.ts";
import { Icon } from "../../ui/icons.tsx";
import { Journey } from "../../ui/Journey.tsx";
import { Picture } from "../../ui/Picture.tsx";
import { Meter, Screen, plural } from "../../ui/ui.tsx";
import { FINAL_TESTS, stamp } from "../today/shared.tsx";
import "../../styles/screens.css";

const CONTRAST: Record<Contrast, { name: string; example: string }> = {
  voicing: { name: "Voicing", example: "てんき・でんき" }, long: { name: "Long vowels", example: "おばさん・おばあさん" }, sokuon: { name: "Small っ", example: "きて・きって" },
  nasal: { name: "The ん beat", example: "しどう・しんどう" }, "ra-na": { name: "ら and な", example: "はら・はな" },
};
const Num = ({ r }: { r: Ratio }) => <>{r.right} <span class="of">of {r.of}</span></>;

export function ProgressScreen({ app }: { app: App }) {
  const e = useMemo(() => evidence(app.progress, app.course, app.day), [app.progress, app.course, app.day]);
  const when = e.pilotDay === null ? "Sessions haven't started yet." : e.pilotOver ? `Day ${e.pilotDay}. The 14-day pilot is over.` : `Day ${e.pilotDay} of 14.`;
  return (
    <Screen class="with-tabs">
      <div class="page-title"><h1 class="h1">Progress</h1><p class="muted">{when} Listening and reading are counted apart.</p></div>
      <Journey done={completedCount(app.progress)} />
      <Skill id="p-l" title="Listening" how="You hear a word and choose its meaning." s={e.listening} empty="No words yet. They appear here after your first session." />
      <Skill id="p-r" title="Reading" how="You see a word in kanji and type how it sounds." s={e.reading} empty="No words yet. A reading prompt opens after you recognise the word by ear on a later day." />
      <ByEar heard={e.heard} />
      <Contrasts rows={e.contrasts} />
      <Tests app={app} contrasts={e.contrasts} />
      <Measures list={e.measures} />
      <div class="note small stack g2"><p class="h3">What 14 days can show</p><p class="muted measure">One learner over two weeks gives a rough signal, not proof. A result from 160 trials can move about 10 points by chance, and a result from 10 questions can move more. Use this to choose the next step. It says nothing about your JLPT level.</p></div>
    </Screen>
  );
}

function Skill({ id, title, how, s, empty }: { id: string; title: string; how: string; s: SkillEvidence; empty: string }) {
  return (
    <section class="sect" aria-labelledby={id}>
      <div class="sect-head"><Picture name={id === "p-l" ? "ear" : "open-book"} size={40} /><div><h2 class="sect-h" id={id}>{title}</h2><p class="small muted">{how}</p></div></div>
      {s.met === 0 ? <p class="empty muted measure">{empty}</p> : (
        <dl class="facts">
          <div class="fact"><dt>Right at least once</dt><dd class="val"><Num r={{ right: s.correctOnce, of: s.met }} /></dd><dd class="wide"><Meter value={s.correctOnce / s.met} label={`${title}, right at least once`} /></dd></div>
          <div class="fact"><dt>Right after 14 days or more</dt><dd class="val"><Num r={{ right: s.known, of: s.met }} /></dd><dd class="wide"><Meter value={s.known / s.met} label={`${title}, right after 14 days or more`} /></dd>
            <dd class="wide small muted">{s.tested14 ? `${plural(s.tested14, "word")} came back after a gap that long.` : "No word has had a gap that long yet."} Only this counts as known.</dd></div>
        </dl>
      )}
    </section>
  );
}

const slipName = (s: Slip) => (s === "other" ? { name: "Other sounds", example: "" } : CONTRAST[s]);
function ByEar({ heard }: { heard: ReturnType<typeof evidence>["heard"] }) {
  return (
    <section class="sect" aria-labelledby="p-e">
      <div class="sect-head"><Picture name="keyboard" size={40} /><div><h2 class="sect-h" id="p-e">Typed by ear</h2><p class="small muted">What you typed on listening cards. It never changes when a card comes back.</p></div></div>
      {!heard ? <p class="empty muted measure">Nothing typed yet. You type each word you hear before you choose its meaning.</p> : (
        <dl class="facts">
          <div class="fact"><dt>Words typed right</dt><dd class="val"><Num r={heard.ratio} /></dd><dd class="wide"><Meter value={heard.ratio.right / heard.ratio.of} label="Words typed right by ear" /></dd></div>
          {heard.slips.map(({ slip, words }) => (
            <div class="fact" key={slip}><dt>{slipName(slip).name}{slipName(slip).example && <> <span class="small muted nb" lang="ja">{slipName(slip).example}</span></>}</dt><dd class="val">{words} <span class="of">misheard</span></dd></div>))}
        </dl>
      )}
    </section>
  );
}

type ContrastRow = ReturnType<typeof evidence>["contrasts"][number];
function Contrasts({ rows }: { rows: ContrastRow[] }) {
  const some = rows.some((r) => r.training);
  return (
    <section class="sect" aria-labelledby="p-c">
      <div class="sect-head"><Picture name="headphone" size={40} /><div><h2 class="sect-h" id="p-c">Sound pairs in practice</h2><p class="small muted">Your latest 24 answers for each contrast. Guessing gives about half.</p></div></div>
      {!some ? <p class="empty muted measure">No practice trials yet. Sound pairs come up as an ear task in the sessions.</p> : (
        <dl class="facts">{rows.map((r) => (
          <div class="fact" key={r.contrast}>
            <dt>{CONTRAST[r.contrast].name} <span class="small muted nb" lang="ja">{CONTRAST[r.contrast].example}</span></dt>
            <dd class={`val ${r.training ? "" : "none"}`}>{r.training ? <Num r={r.training} /> : "None yet"}</dd>
            {r.training && <dd class="wide"><Meter value={r.training.right / r.training.of} label={`${CONTRAST[r.contrast].name}, right answers in practice`} /></dd>}
          </div>))}</dl>
      )}
    </section>
  );
}

const scored = (a: Assessment | undefined, only?: string[]): Ratio | null => {
  if (!a?.finishedAt) return null;
  const items = only ? a.order.filter((x) => only.includes(x)) : a.order;
  return items.length ? { right: items.filter((x) => a.results[x]).length, of: items.length } : null;
};
function Tests({ app, contrasts }: { app: App; contrasts: ContrastRow[] }) {
  const get = (id: AssessmentId) => app.progress.assessments.find((a) => a.id === id);
  const words = get("final-audio")?.finishedAt ? get("final-audio")!.order : null;
  const paper = get("base-paper");
  // The real days: the tests may be late or split over several days.
  const taken = FINAL_TESTS.flatMap((id) => get(id)?.finishedAt ?? []).sort(), date = (iso: string) => stamp(iso).split(",")[0]!;
  const last = taken.length ? [...new Set([date(taken[0]!), date(taken.at(-1)!)])].join(" to ") : null;
  const rows: { label: string; sub?: boolean; ja?: string; a: Ratio | null; b: Ratio | null; once?: boolean }[] = [
    { label: "All 100 words", a: scored(get("base-audio")), b: null, once: true },
    { label: "Words from sessions 1–7", a: words ? scored(get("base-audio"), words) : null, b: scored(get("final-audio")) },
    { label: "Those words, typed right", a: words ? typedWords(get("base-audio"), app.course, words) : typedWords(get("base-audio"), app.course), b: typedWords(get("final-audio"), app.course) },
    { label: "New dialogue", a: scored(get("base-dialogue")), b: scored(get("final-dialogue")) },
    { label: "Sounds typed in its lines", a: typedLines(get("base-dialogue"), app.course.tests.a), b: typedLines(get("final-dialogue"), app.course.tests.b) },
    { label: "Sound pairs, new voice", a: scored(get("base-pairs")), b: scored(get("final-pairs")) },
    ...contrasts.map((c) => ({ label: CONTRAST[c.contrast].name, sub: true, a: c.before, b: c.after })),
  ];
  const any = rows.some((r) => r.a || r.b);
  const cell = (r: Ratio | null, none: string) => (r ? <td><Num r={r} /></td> : <td class="none">{none}</td>);
  return (
    <section class="sect" aria-labelledby="p-t">
      <div class="sect-head"><Picture name="bar-chart" size={40} /><div><h2 class="sect-h" id="p-t">Baseline and final</h2><p class="small muted">Before session 1, and again {last ? `on ${last}` : "from day 15"}.</p></div></div>
      {!any ? <p class="empty muted measure">No test is finished yet. The baseline results appear here first.</p> : (
        <table class="tbl cmp">
          <caption class="vh">Right answers in the baseline and final tests</caption>
          <thead><tr><th scope="col"><span class="vh">Test</span></th><th scope="col">Baseline</th><th scope="col">Final</th></tr></thead>
          <tbody>{rows.map((r) => (r.sub && !r.a && !r.b ? null
            : <tr key={r.label} class={r.sub ? "sub" : ""}><th scope="row">{r.label}</th>{cell(r.a, r.label.startsWith("Words") && !words ? "Day 15" : "Not taken")}{r.once ? <td class="none">Not repeated</td> : cell(r.b, "Day 15")}</tr>))}</tbody>
        </table>
      )}
      {any && <p class="small muted measure">The sessions teach the words you missed on day 0. So the first number for the words from sessions 1–7 is low by design, and a part of the rise comes from that choice.</p>}
      {([["Baseline", get("base-dialogue")], ["Final", get("final-dialogue")]] as const).map(([l, x]) => skippedNote(x ?? undefined) && <p key={l} class="small rust measure">{l} dialogue: {skippedNote(x ?? undefined)}</p>)}
      <p class="small muted measure">{paper?.finishedAt ? <>Paper test marked as done on {stamp(paper.finishedAt).split(",")[0]}. {paper.note ? <>Your note: <span class="ink">{paper.note}</span></> : "No score was written down."}</> : "The official paper test isn't marked as done."}</p>
    </section>
  );
}

function Measures({ list }: { list: Measure[] }) {
  return (
    <section class="sect" aria-labelledby="p-m">
      <div class="sect-head"><Picture name="bullseye" size={40} /><div><h2 class="sect-h" id="p-m">Pilot targets</h2><p class="small muted">Six separate checks. They are never added up into one score.</p></div></div>
      <ul class="facts">{list.map((m) => (
        <li class="fact" key={m.id}>
          <span>{m.label}</span><span class={`val ${m.value ? "" : "none"}`}>{m.value ?? "No data yet"}</span>
          <span class="wide small muted">Target: {m.target}.{m.basis ? ` ${m.basis}.` : ""}</span>
          <Status m={m} />
        </li>))}</ul>
    </section>
  );
}
function Status({ m }: { m: Measure }) {
  if (m.status === "no data yet") return null;
  const met = m.status === "met";
  return (
    <span class="wide small">
      <span class={met ? "ok pine" : m.open ? "ok muted" : "ok rust"}><Icon name={met ? "check" : m.open ? "slow" : "cross"} class="i16" />{met ? (m.open ? "Met so far" : "Met") : m.open ? "Not there yet" : "Not met"}</span>
      {!met && !m.open && <span class="muted"> Next step: {m.ifMissed}</span>}
    </span>
  );
}
