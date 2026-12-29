import { addDays } from "../../lib/days.ts";
import { workload } from "../../lib/scheduler.ts";
import { cardRows, heardRow, pairRow } from "../../lib/tally.ts";
import { Journey } from "../../ui/Journey.tsx";
import { Party } from "../../ui/Party.tsx";
import { completedCount } from "../../lib/journey.ts";
import { Button, plural, useOnce } from "../../ui/ui.tsx";
import { TESTS_NEXT, testsNext } from "../today/shared.tsx";
import { useFocusOn, useKit } from "./hooks.ts";
import { Frame } from "./parts.tsx";
import { Roleplay } from "./Roleplay.tsx";
import { Tally } from "./Tally.tsx";

export function Summary() {
  const { app, announce } = useKit(), once = useOnce(), head = useFocusOn<HTMLHeadingElement>("summary");
  const { progress: p, course } = app, a = p.active;
  if (!a) return null;
  const d = course.dialogues.find((x) => x.id === a.dialogueId);
  const rows = [...cardRows(p, a), ...heardRow(p, course, a.id)];
  const day = a.dialogueDay, picks = day === "A" ? a.answers : a.gapAnswers, key = d ? (day === "A" ? d.questions : d.gaps) : [];
  const tried = picks.filter((x) => x !== null).length;
  if (d) rows.push({ name: `Dialogue ${d.lesson}`, value: tried ? `${picks.filter((x, i) => x !== null && x === key[i]?.answer).length} of ${tried}` : "–", note: tried ? (day === "A" ? "questions right" : "gaps right") : "no answers" });
  rows.push(...pairRow(p, a.startedAt));
  const next = workload(p, course, addDays(app.day, 1)), tests = testsNext(p, a.day);
  return (
    <Frame block="Finish" class="summary" footer={<Button onClick={() => void once(() => app.actions.event({ e: "finish" }))}>Done</Button>}>
      <Party />
      <div class="stack g2">
        <h1 class="h1" tabIndex={-1} ref={head}>Session {a.n} is saved</h1>
        {d && !tests && <p class="muted">{a.dialogueDone ? (day === "A" ? `You met “${d.title}”. Next time you use it.` : `“${d.title}” is finished. A new dialogue comes next.`) : `“${d.title}” was not finished, so it comes back next session.`}</p>}
      </div>
      <section aria-labelledby="held"><h2 class="cap faint sec" id="held">Today</h2>
        <Tally rows={rows} />
      </section>
      <section aria-labelledby="next" class="stack g1"><h2 class="cap faint sec" id="next">Tomorrow</h2>
        {tests ? <p class="muted">{TESTS_NEXT}</p> : <>
          <p class="lead num">{plural(next.due, "review")}, {plural(next.fresh, "new prompt")}</p>
          <p class="muted">About {plural(Math.max(1, Math.round(next.minutes)), "minute")} of cards. The dialogue and practice take the rest.</p>
        </>}
      </section>
      <Journey done={completedCount(p) + (a.dialogueDone ? 1 : 0)} />
      {d && <Roleplay dialogue={d} announce={announce} />}
    </Frame>
  );
}
