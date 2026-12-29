import { useState } from "preact/hooks";
import { Icon } from "../../ui/icons.tsx";
import { Button, IconButton, Screen, useOnce } from "../../ui/ui.tsx";
import { PaperArt } from "../install/art.tsx";
import { JLPT_SAMPLES } from "../today/shared.tsx";
import type { TestProps } from "./AssessmentScreen.tsx";

/** The only test that happens outside Mimi. Mimi stores that it was done, and a score if the learner types one. */
export function PaperTest({ a, finish, save, leave }: TestProps) {
  const once = useOnce();
  const [note, setNote] = useState(a.note ?? "");
  const [scoring, setScoring] = useState(false);
  const done = !!a.finishedAt;
  const trimmed = note.trim();
  const footer = done && !scoring ? <Button onClick={leave}>Back to Today</Button>
    : scoring ? <><Button onClick={() => once(async () => { if (await finish({ note: trimmed || undefined })) leave(); })}>{trimmed ? "Save the score" : "Save without a score"}</Button><Button variant="quiet" block onClick={() => setScoring(false)}>Not finished yet</Button></>
    : <><Button onClick={() => setScoring(true)}>I've done the paper test</Button><Button variant="quiet" block onClick={() => once(async () => { if (trimmed === (a.note ?? "") || (await save({ note: trimmed || undefined }))) leave(); })}>Not yet, do it later</Button></>;
  return (
    <Screen left={<IconButton icon="close" label="Back to Today" onClick={leave} />} footer={footer}>
      {scoring ? (
        <>
          <div class="page-title"><p class="small muted">Official sample test</p><h1 class="h1">How did it go?</h1><p class="muted measure">Write the score the way you marked it. You can also leave this empty.</p></div>
          <label class="stack g2"><span class="h3">Score note, optional</span><input class="field" style={{ fontFamily: "var(--ui)", fontSize: "var(--f-lead)", textAlign: "left" }} value={note} maxLength={120} placeholder="For example, vocabulary 14 of 21" enterkeyhint="done" onInput={(e) => setNote(e.currentTarget.value)} /></label>
        </>
      ) : (
        <>
          <div class="row top between g4"><div class="page-title grow"><p class="small muted">On paper, away from the app</p><h1 class="h1">Official N5 sample test</h1></div><div style={{ width: "72px", flex: "none" }}><PaperArt /></div></div>
          {done ? <div class="note good"><p>Done. {a.note ? <>Your note: {a.note}</> : "No score was written down."}</p></div>
            : <p class="muted measure">Mimi can't give this test. It comes from the people who make the JLPT, and it covers reading and vocabulary as well as listening.</p>}
          <ol class="rows numbered">
            <li>Open the official sample questions, ideally on a computer, and print them.</li>
            <li>Work with a pen and a timer, without a dictionary.</li>
            <li>Mark it with the official answers and write the score down.</li>
          </ol>
          <p><a class="link" href={JLPT_SAMPLES} target="_blank" rel="noopener noreferrer">Official JLPT sample questions<Icon name="chevron" class="i16" /></a><span class="small muted" style={{ display: "block" }}>Opens jlpt.jp. Needs a connection.</span></p>
        </>
      )}
    </Screen>
  );
}
