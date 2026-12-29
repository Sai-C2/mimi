import type { ComponentChildren } from "preact";
import type { Course } from "../types.ts";
import { Icon } from "./icons.tsx";
import { Face, PersonShape, type Mood } from "./Person.tsx";
import "../styles/visuals.css";

/** Mimi is Japanese for ear, so Mimi is a rabbit. The ears stand up to listen and hang after a miss. */
function Rabbit({ mood }: { mood: Mood }) {
  const ear = (side: "left" | "right") => (
    <g class={`rabbit-ear ${side}`}><path fill="#fffdf6" stroke="#d9cfbd" stroke-width="1.2" d={side === "left" ? "M21.500 15C13 1 13-14 19.500-15S29 0 28.500 13z" : "M42.500 15C51 1 51-14 44.500-15S35 0 35.500 13z"} /><path fill="#f3b3a6" d={side === "left" ? "M22 9C17-1 17-10 20-11S26 0 26 9z" : "M42 9C47-1 47-10 44-11S38 0 38 9z"} /></g>
  );
  return (
    <g>
      {ear("left")}{ear("right")}
      <path fill="#fffdf6" stroke="#d9cfbd" stroke-width="1.2" d="M10 66c0-13 9-20 22-20s22 7 22 20z" />
      <path fill="#fffdf6" stroke="#d9cfbd" stroke-width="1.2" d="M13.500 28C13.500 17 21 10.500 32 10.500S50.500 17 50.500 28 43 45.500 32 45.500 13.500 39 13.500 28z" />
      <path fill="#14594b" d="M18.500 43c7 5.500 20 5.500 27 0l1.800 4.600c-8 6.200-22.600 6.200-30.600 0zM36 50l9 10-9 .5z" />
      <g fill="#ec8f78" opacity="0.5"><circle cx="20.500" cy="33.500" r="3" /><circle cx="43.500" cy="33.500" r="3" /></g>
      <path fill="#c96f5c" d="M30.300 30.800h3.400L32 32.700z" />
      <Face mood={mood} dx={7.4} />
    </g>
  );
}

/** Who says a sound: the person who has this voice in the dialogues. The rabbit has the voice that only the tests use. It depends on the recording and never on the answer. */
const BY_VOICE: Record<string, string> = { s1: "Tanaka", s2: "Li", s3: "Sato", f1: "Tanaka", f2: "Woman", m1: "Li", m2: "Sato", kw: "Tanaka", km: "Li", tm: "Sato" };
export const speaker = (audioId: string): string => BY_VOICE[audioId.split("/").at(-1) ?? ""] ?? "Mimi";
/** Who says a sentence: its speaker in the dialogue, and Tanaka everywhere else, because she has the voice of the example sentences. */
export function sayer(course: Course, audioId: string): string {
  const [kind, id, n] = audioId.split("/") as [string, string, string | undefined], d = /^(line|slow|gap|gram)$/.test(kind) ? [...course.dialogues, course.tests.a, course.tests.b].find((x) => x.id === id) : undefined;
  if (!d) return /^(example|say|check)$/.test(kind) ? "Tanaka" : speaker(audioId);
  const cast = Object.values(d.speakers), key = kind === "line" || kind === "slow" ? d.lines[Number(n)]?.speaker : undefined;
  return (key ? d.speakers[key] : cast[Number(n) % cast.length])?.name ?? "Mimi";
}
const TURN = ["Mimi", "Li", "Tanaka", "Sato", "Mai", "Woman"];
/** Takes turns where nobody speaks, as with a written question. */
export const someone = (n: number): string => TURN[n % TURN.length]!;

/** A character with a face for the moment. Decoration: the words beside it carry everything, so VoiceOver skips it. */
export function Buddy({ who = "Mimi", mood = "calm", busy, small }: { who?: string; mood?: Mood; /** Speaking right now. */ busy?: boolean; small?: boolean }) {
  return (
    <span class={`buddy ${small ? "small" : ""}`} data-mood={mood} data-busy={busy || undefined} data-who={who === "Mimi" ? "mimi" : undefined} aria-hidden="true">
      <svg viewBox="0 -16 64 80">{who === "Mimi" ? <Rabbit mood={mood} /> : <PersonShape who={who} mood={mood} />}</svg>
    </span>
  );
}
/** A character and what it says. With `right` it is the verdict on an answer: an icon, a word and a colour all say the same. */
export function Talk({ who, mood, busy, right, title, children, small }: { who?: string; mood?: Mood; busy?: boolean; right?: boolean; title?: ComponentChildren; children?: ComponentChildren; small?: boolean }) {
  return (
    <div class="talk" data-right={right}>
      <Buddy who={who} mood={mood ?? (right === undefined ? "calm" : right ? "right" : "wrong")} busy={busy} small={small} />
      <div class="bubble">{title && <div class="h3 said">{right !== undefined && <Icon name={right ? "check" : "cross"} />}<div>{title}</div></div>}{children}</div>
    </div>
  );
}
const YES = ["Right!", "Yes!", "You got it!", "Right, well heard!"], NO = ["Not this time.", "Not quite.", "That's not it."];
/** The same words in turn, so that a long test does not repeat itself. The first word already says right or wrong. */
export const verdict = (right: boolean, n = 0, ear = true): string => (right ? YES.slice(0, ear ? 4 : 3) : NO)[n % (right ? (ear ? 4 : 3) : 3)]!;
