export type Part = { block: string; label: string; minutes: number; state?: "past" | "now" | "next" };

/** Five parts drawn to scale: a longer part takes more height. */
export function Timeline({ parts, running }: { parts: Part[]; running?: boolean }) {
  let at = 0;
  return (
    <ol class={`timeline ${running ? "running" : ""}`} aria-label="Session plan">
      {parts.map((p) => {
        const from = at; at += p.minutes;
        return (
          <li key={p.block} class="tl" data-core={p.block === "dialogue" ? "" : undefined} data-state={p.state} style={{ flex: `${p.minutes} 1 0` }}>
            <span class="at num" aria-hidden="true">{p.minutes > 0 ? from : ""}</span><span class="bar" />
            <span class="name">{p.label}{p.state === "now" && <span class="vh"> (you are here)</span>}{p.state === "past" && <span class="vh"> (finished)</span>}</span>
            <span class="len num">{p.minutes > 0 ? `${p.minutes} min` : "Paused"}</span>
          </li>
        );
      })}
    </ol>
  );
}
