import { useCallback, useMemo, useRef, useState } from "preact/hooks";
import type { App } from "../../app/contract.ts";
import type { Step } from "../../types.ts";
import { Button, Screen } from "../../ui/ui.tsx";
import { CardStepView } from "./cards.tsx";
import { DialogueStepView, ReplayView, StayView } from "./dialogue.tsx";
import { KitContext, useSessionClock, type Kit, type ReportTarget } from "./hooks.ts";
import { ReportSheet } from "./parts.tsx";
import { PracticeView } from "./practice.tsx";
import { Summary } from "./Summary.tsx";
import "../../styles/session.css";

/** Remounts the content for each new showing, never for the passing of time. */
const stepKey = (s: Step) =>
  s.k === "card" ? `card.${s.phase}.${s.index}.${s.cardId}` : s.k === "practice" ? `practice.${s.phase}.${s.kind}` : s.k === "dialogue" ? `dialogue.${s.dialogueId}.${s.day}` : s.k === "summary" ? "summary" : `${s.k}.${s.dialogueId}`;

/** The study session. It shows app.step, sends what happened, and stores nothing itself. */
export function SessionScreen({ app }: { app: App }) {
  const [said, setSaid] = useState<{ n: number; text: string; /** Unset: holds no answer and may stay. */ at?: string }>({ n: 0, text: "" });
  const [wrong, setWrong] = useState<ReportTarget | null>(null);
  useSessionClock(app);
  // What was announced can hold an answer, so it leaves the page together with the item it belongs to.
  const place = app.step ? `${stepKey(app.step)}.${app.progress.active?.practicePos}.${app.progress.active?.dialogueStep}` : "", here = useRef(place);
  here.current = place;
  const announce = useCallback((text: string) => setSaid((x) => ({ n: x.n + 1, text, at: here.current })), []);
  const kit = useMemo<Kit>(() => ({ app, announce, report: setWrong }), [app, announce]);
  const { step } = app;
  if (!step) return <Screen center><h1 class="h2">Your session is saved</h1><Button onClick={() => app.actions.go("today")}>Back to Today</Button></Screen>;
  return (
    <KitContext.Provider value={kit}>
      <div key={stepKey(step)} class="contents">
        {step.k === "card" ? <CardStepView step={step} />
          : step.k === "dialogue" ? <DialogueStepView step={step} />
          : step.k === "practice" ? <PracticeView step={step} />
          : step.k === "stay" ? <StayView step={step} />
          : step.k === "replay" ? <ReplayView step={step} />
          : <Summary />}
      </div>
      <div class="vh" role="status" aria-live="polite">{said.text && (said.at === undefined || said.at === place) && <span key={said.n}>{said.text}</span>}</div>
      {wrong && (
        <ReportSheet label={wrong.label} cardId={wrong.cardId} onClose={() => setWrong(null)}
          onSend={async (note) => {
            // Not stored: the sheet stays open with the note, and the message above says why.
            if (!(await app.actions.report(wrong.ref, wrong.label, note, wrong.cardId))) return;
            setWrong(null);
            setSaid((x) => ({ n: x.n + 1, text: "Reported. Thank you, it is on your list in Settings." }));
            wrong.after?.();
          }} />
      )}
    </KitContext.Provider>
  );
}
