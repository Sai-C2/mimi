/** The people of the dialogues, drawn for Mimi on a 64 × 64 grid. Each keeps one look everywhere. */
type Look = { hair: "short" | "part" | "bob" | "long" | "bun" | "wavy"; tone: string; skin?: string; top: string; collar?: "shirt" | "hood" | "tie" | "round" | "scarf"; glasses?: boolean };
const LOOKS: Record<string, Look> = {
  Li: { hair: "short", tone: "#22262b", top: "#3f7fa6", collar: "hood" },
  Tanaka: { hair: "bob", tone: "#3a2a26", top: "#1f7a66", collar: "shirt" },
  Woman: { hair: "wavy", tone: "#5a3a2a", top: "#d98a3a", collar: "scarf" },
  "Shop assistant": { hair: "bun", tone: "#2c2422", top: "#c9553d", collar: "round" },
  Sato: { hair: "part", tone: "#33302e", top: "#39465e", collar: "tie", glasses: true },
  "Hotel staff": { hair: "bun", tone: "#1f2023", top: "#8a2f3b", collar: "scarf" },
  Mai: { hair: "long", tone: "#2b211f", top: "#e2a23a", collar: "round" },
  // The people of the two unseen dialogues.
  "Station staff": { hair: "bob", tone: "#26221f", top: "#2f4a6d", collar: "tie" },
  Friend: { hair: "short", tone: "#4a3324", top: "#7a5aa0", collar: "round" },
  "Restaurant staff": { hair: "bun", tone: "#3a2a26", top: "#7a2f2f", collar: "shirt" },
  Man: { hair: "part", tone: "#2a2622", top: "#5d7a45", collar: "shirt" },
  Sister: { hair: "long", tone: "#4a3026", top: "#c65f86", collar: "scarf" },
};
const BACK: Partial<Record<Look["hair"], string>> = {
  bob: "M15 41C11 18 18 5 32 5s21 13 17 36c-4 2-8 2-11 0H26c-3 2-7 2-11 0z", wavy: "M13 46c-3-3 0-6-1-10C9 17 18 4 32 4s23 13 20 32c-1 4 2 7-1 10-3 3-9 2-12-1H25c-3 3-9 4-12 1z",
  long: "M13 55C9 24 16 5 32 5s23 19 19 50c-4 2-9 1-12-1H25c-3 2-8 3-12 1z", bun: "M17 32C14 14 21 7 32 7s18 7 15 25z",
};
const FRONT: Record<Look["hair"], string> = {
  short: "M17.5 27C15 12 22 5.5 33 5.500S49 13 46.5 27c-1.5-1-2-4-3-7-3 1-6-.5-8-2.5-3 3-9 3.5-13 2-2 2-3 5-5 7.500z", part: "M17.5 27C15 12 22 6 32 6s17 6 14.5 21c-2-2-2-6-4-8.5-7 .5-14-1.5-18-5-1 6-5 8-7 13.500z",
  bob: "M18 27c0-12 6-17 14-17s14 5 14 17c-3-2-5-5-6-8-5 3-15 4-22 8z", wavy: "M18 27c-1-12 6-17 14-17s15 5 14 17c-4-3-8-6-10-11-3 6-10 9-18 11z",
  long: "M18 28c-1-13 6-18 14-18s15 5 14 18l-2.5-7h-23z", bun: "M17.5 27C16 13 23 8 32 8s16 5 14.5 19c-3-3-6-8-14.5-9.500C24 19 20.5 24 17.5 27z",
};

/** How somebody feels about what just happened. `calm` is the face of the dialogues. */
export type Mood = "calm" | "ask" | "right" | "wrong";
const INK = "#2a2a2a", LIP = "#a24a37";
/** Eyes and mouth around x 32 and y 28.5, the same for people and for Mimi. The groups `eyes` and `mouth` are moved by the style sheet. */
export function Face({ mood, dx = 5.3 }: { mood: Mood; /** From the middle to each eye. */ dx?: number }) {
  const [l, r] = [32 - dx, 32 + dx], line = { fill: "none", stroke: INK, "stroke-width": 1.7, "stroke-linecap": "round" as const };
  return (
    <>
      {mood === "right"
        ? <path {...line} stroke-width="2" d={`M${l - 2.6} 29.6q2.6-4.200 5.200 0M${r - 2.6} 29.6q2.6-4.200 5.200 0`} />
        : <g class="eyes" fill={INK}>{[l, r].map((x) => <ellipse key={x} cx={x} cy={mood === "ask" ? 27.9 : 28.5} rx="1.6" ry="2.1" />)}</g>}
      {mood === "wrong" && <path {...line} stroke-width="1.4" d={`M${l - 2.6} 24.200l4-1.700M${r + 2.6} 24.200l-4-1.700`} />}
      {mood === "ask" && <path {...line} stroke-width="1.4" d={`M${l - 2} 23.600q2-1.200 4 0M${r - 2} 22.200q2-1.400 4 0`} />}
      <g class="mouth">{mood === "right" ? <path fill={LIP} d="M27.8 33.200h8.400q-.4 5-4.200 5t-4.200-5z" /> : mood === "ask" ? <ellipse cx="32" cy="35.200" rx="1.9" ry="2" fill={LIP} />
        : <path {...line} stroke={LIP} d={mood === "wrong" ? "M29.200 36.200q2.800-2 5.600 0" : "M28.5 34.300q3.5 3 7 0"} />}</g>
    </>
  );
}

export const knows = (who: string): boolean => who in LOOKS;
export function PersonShape({ who, mood = "calm" }: { who: string; mood?: Mood }) {
  const l = LOOKS[who];
  if (!l) return null;
  const skin = l.skin ?? "#f3cda8";
  return (
    <g>
      {l.hair === "bun" && <circle cx="32" cy="5.5" r="6" fill={l.tone} />}
      {BACK[l.hair] && <path fill={l.tone} d={BACK[l.hair]} />}
      <path fill={l.top} d="M6 64c0-13 10-18.5 26-18.500S58 51 58 64z" />
      <path fill="#e3b48b" d="M26.5 37h11v9.500a5.5 4.5 0 0 1-11 0z" />
      {l.collar === "hood" && <path fill="none" stroke="#2f658a" stroke-width="3.5" stroke-linecap="round" d="M23 46.5c1 7 17 7 18 0" />}
      {l.collar === "round" && <path fill="none" stroke="#fff6e4" stroke-width="2.5" stroke-linecap="round" d="M24.5 46.5c1 6.5 14 6.5 15 0" />}
      {(l.collar === "shirt" || l.collar === "tie") && <path fill="#fffdf6" d="M25 45l7 8 7-8 3 2-6 11h-8l-6-11z" />}
      {l.collar === "tie" && <path fill="#c9553d" d="M30 53h4l1.5 11h-7z" />}
      {l.collar === "scarf" && <path fill="#fff1d2" d="M23.5 45c4 5 13 5 17 0l1.5 4c-5 5-15 5-20 0zM33 50l6 9-7-1z" />}
      <circle cx="18.8" cy="28" r="3" fill={skin} /><circle cx="45.2" cy="28" r="3" fill={skin} />
      <path fill={skin} d="M19 23c0-9 5-13 13-13s13 4 13 13c0 11-5 18-13 18s-13-7-13-18z" />
      <path fill={l.tone} stroke={l.tone} stroke-width="0.9" d={FRONT[l.hair]} />
      <g fill="#ec8f78" opacity="0.45"><circle cx="23.5" cy="33" r="2.4" /><circle cx="40.5" cy="33" r="2.4" /></g>
      <Face mood={mood} />
      {l.glasses && <g fill="none" stroke="#2b3138" stroke-width="1.3"><circle cx="26.5" cy="28.5" r="4.3" /><circle cx="37.5" cy="28.5" r="4.3" /><path d="M30.8 28h2.4" /></g>}
    </g>
  );
}
