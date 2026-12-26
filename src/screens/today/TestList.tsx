import type { AssessmentId } from "../../types.ts";
import { Icon } from "../../ui/icons.tsx";
import { TESTS } from "./shared.tsx";

export function TestList({ ids, done, next, label }: { ids: AssessmentId[]; done: AssessmentId[]; next?: AssessmentId; label: string }) {
  return (
    <ol class="tests" aria-label={label}>
      {ids.map((id, i) => {
        const state = done.includes(id) ? "done" : id === next ? "next" : "later";
        return (
          <li key={id} data-state={state}>
            <span class="dot">{state === "done" ? <><Icon name="check" class="i16" /><span class="vh">Done</span></> : i + 1}</span>
            <div><p class="name h3">{TESTS[id].name}</p><p class="small muted num">{TESTS[id].detail}{state !== "done" && <>, <span class="nb">about {TESTS[id].minutes} min</span></>}</p></div>
          </li>
        );
      })}
    </ol>
  );
}
