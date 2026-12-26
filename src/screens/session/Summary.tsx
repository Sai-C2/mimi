import { useState } from "preact/hooks";
import { addDays } from "../../lib/days.ts";
import { roleplayPrompt } from "../../lib/roleplay.ts";
import { workload } from "../../lib/scheduler.ts";
import { cardRows, pairRow } from "../../lib/tally.ts";
import { Button, plural, useOnce } from "../../ui/ui.tsx";
import { useFocusOn, useKit } from "./hooks.ts";
import { Frame } from "./parts.tsx";
import { Tally } from "./Tally.tsx";

export function Summary() {
  const { app, announce } = useKit(), once = useOnce(), head = useFocusOn<HTMLHeadingElement>("summary");
  const { progress: p, course } = app, a = p.active;
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  if (!a) return null;
  const d = course.dialogues.find((x) => x.id === a.dialogueId);
  const rows = cardRows(p, a);
  const day = a.dialogueDay, picks = day === "A" ? a.answers : a.gapAnswers, key = d ? (day === "A" ? d.questions : d.gaps) : [];
  const tried = picks.filter((x) => x !== null).length;
  if (d) rows.push({ name: `Dialogue ${d.lesson}`, value: tried ? `${picks.filter((x, i) => x !== null && x === key[i]?.answer).length} of ${tried}` : "–", note: tried ? (day === "A" ? "questions right" : "gaps right") : "no answers" });
  rows.push(...pairRow(p, a.startedAt));
  const next = workload(p, course, addDays(app.day, 1));
  const copy = async () => {
    try { await navigator.clipboard.writeText(roleplayPrompt(d!)); setCopied("yes"); announce("Prompt copied."); } catch { setCopied("no"); }
  };
  return (
    <Frame block="Finish" class="summary" footer={<Button onClick={() => void once(() => app.actions.event({ e: "finish" }))}>Done</Button>}>
      <div class="stack g2">
        <h1 class="h1" tabIndex={-1} ref={head}>Session {a.n} is saved</h1>
        {d && <p class="muted">{a.dialogueDone ? (day === "A" ? `You met “${d.title}”. Next time you use it.` : `“${d.title}” is finished. A new dialogue comes next.`) : `“${d.title}” was not finished, so it comes back next session.`}</p>}
      </div>
      <section aria-labelledby="held"><h2 class="cap faint sec" id="held">Today</h2>
        <Tally rows={rows} />
      </section>
      <section aria-labelledby="next" class="stack g1"><h2 class="cap faint sec" id="next">Tomorrow</h2>
        <p class="lead num">{plural(next.due, "review")}, {plural(next.fresh, "new prompt")}</p>
        <p class="muted">About {plural(Math.max(1, Math.round(next.minutes)), "minute")} of cards. The dialogue and practice take the rest.</p>
      </section>
      {d && (
        <section class="after-hours stack g2" aria-labelledby="talk">
          <h2 class="h3" id="talk">Talk to Claude</h2>
          <p class="small muted">Optional, needs the internet, and outside your 30 minutes. Copy a short roleplay for this dialogue and paste it into Claude.</p>
          <div><Button variant="secondary" small icon={copied === "yes" ? "check" : "copy"} onClick={() => void copy()}>{copied === "yes" ? "Copied" : "Copy the roleplay prompt"}</Button></div>
          {copied === "no" && <div role="alert" class="stack g2"><p class="small rust">Copying was refused. Select the text below instead.</p><textarea class="field prompt-text" readOnly rows={5} value={roleplayPrompt(d)} onFocus={(e) => e.currentTarget.select()} aria-label="Roleplay prompt" /></div>}
        </section>
      )}
    </Frame>
  );
}
