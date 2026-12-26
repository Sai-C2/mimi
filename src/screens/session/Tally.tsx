import type { TallyRow } from "../../lib/tally.ts";

/** Result rows, the same on the finish screen and on Today afterwards. */
export const Tally = ({ rows }: { rows: TallyRow[] }) => (
  <dl class="tally">{rows.map((r) => <div key={r.name}><dt>{r.name}</dt><dd><b class="num">{r.value}</b>{r.note && <span class="small muted"> {r.note}</span>}</dd></div>)}</dl>
);
