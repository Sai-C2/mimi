import { pictureFile } from "./pictures.ts";
import "../styles/visuals.css";

const DAYS = 14, NAMES = ["the shore", "the shore", "the shore", "the rice fields", "the rice fields", "the rice fields", "the village", "the village", "the forest", "the forest", "the forest", "the foothills", "the foothills", "the snow line", "the summit"];
/** Places of the 14 lanterns, from the sea to the summit. */
const STOPS: [number, number][] = [[20, 146], [45, 150], [70, 145], [94, 137], [118, 141], [142, 147], [167, 142], [189, 132], [212, 126], [235, 128], [257, 119], [268, 101], [258, 84], [268, 65]];
const path = STOPS.map(([x, y], i) => { if (!i) return `M${x} ${y}`; const [a, b] = STOPS[i - 1]!, m = (a + x) / 2; return `C${m} ${b} ${m} ${y} ${x} ${y}`; }).join("");

/** The 14 sessions of the pilot as a walk from the sea to the top of a mountain. One lantern is lit for each finished session. */
export function Journey({ done, note = true }: { /** Finished sessions. */ done: number; note?: boolean }) {
  const n = Math.min(DAYS, Math.max(0, done)), at = STOPS[Math.min(n, DAYS - 1)]!, top = n >= DAYS;
  return (
    <figure class="journey">
      <svg viewBox="0 0 340 176" role="img" aria-label={`${n} of ${DAYS} sessions on the way from the sea to the summit`}>
        <defs><linearGradient id="jsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fd0dc" /><stop offset="0.6" stop-color="#dcefe9" /><stop offset="1" stop-color="#fbeccb" /></linearGradient></defs>
        <path fill="url(#jsky)" d="M0 0h340v176H0z" />
        <circle class="sun" cx="62" cy="42" r="17" fill="#f6b84b" /><circle cx="62" cy="42" r="25" fill="#f6b84b" opacity="0.2" />
        <g class="cloud" fill="#fff" opacity="0.92"><path d="M112 40a9 9 0 0 1 17-4 8 8 0 0 1 12 4.5q3 0 3 3h-35q0-3.5 3-3.5z" /><path d="M176 22a7 7 0 0 1 13-3 6 6 0 0 1 9 3.5q2.5 0 2.5 2.5h-27q0-3 2.5-3z" /></g>
        <path fill="#a9c9c4" d="M0 108l46-24 34 16 44-30 48 34 40-18 128 44v46H0z" />
        <path fill="#5f8fa3" d="M170 128l78-88q20-16 40 0l70 84v30H170z" /><path fill="#fff" d="M248 40q20-16 40 0l16 19-12-3-9 9-9-8-9 9-10-8-13 4z" />
        <path fill="#8fc0a0" d="M96 128q60-26 120-14t124-6v68H70z" /><path fill="#bfd98f" d="M58 134q50-16 100 0t110 4 72-8v46H58z" />
        <path fill="#6cb6c9" d="M0 126q34-7 74 10-22 12-26 40H0z" /><path stroke="#fff" stroke-width="1.6" stroke-linecap="round" fill="none" opacity="0.8" d="M8 136q5-3 10 0t10 0M6 164q5-3 10 0t10 0" />
        <path fill="none" stroke="#fff6df" stroke-width="7" stroke-linecap="round" d={path} /><path fill="none" stroke="#e8a33d" stroke-width="2.4" stroke-linecap="round" pathLength="13" stroke-dasharray={`${Math.max(0, Math.min(n, DAYS) - 1)} 14`} opacity={n > 1 ? 1 : 0} d={path} />
        <image href={pictureFile("house")} x="170" y="103" width="24" height="24" /><image href={pictureFile("house")} x="148" y="112" width="18" height="18" />
        {[[202, 98], [222, 98], [236, 90]].map(([x, y], i) => <image key={i} href={pictureFile("evergreen-tree")} x={x} y={y} width="24" height="24" />)}
        {STOPS.map(([x, y], i) => <g key={i} class={i === n && !top ? "stop now" : "stop"}>{i < n && <circle cx={x} cy={y} r="8" fill="#ffcf6b" opacity="0.45" />}<circle cx={x} cy={y} r={i === n ? 5.5 : 4.4} fill={i < n ? "#e2882b" : "#fffdf6"} stroke={i === n ? "#14594b" : i < n ? "#fff6df" : "#8a918b"} stroke-width={i === n ? 2.4 : 1.4} /></g>)}
        <image class="walker" href={pictureFile("person-walking-facing-right")} x={at[0] - 15} y={at[1] - 37} width="30" height="30" />
      </svg>
      {note && <figcaption class="small muted">{top ? "You reached the summit. All 14 sessions are done." : n === 0 ? "14 sessions, from the sea to the summit." : `${n} of ${DAYS} sessions. You are at ${NAMES[n]}.`}</figcaption>}
    </figure>
  );
}
