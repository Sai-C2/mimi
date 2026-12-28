import { audio } from "../platform/audio.ts";

/**
 * What the learner hears and sees when an answer is right or wrong: a chime and a flower mark (花丸, how Japanese teachers mark good work),
 * or a low tone and one ring. It floats over the page, takes no taps, says nothing to VoiceOver (the words do that) and never delays an answer.
 */
let sounds = true, streak = 0;
export const setEffects = (on: boolean) => { sounds = on; };

let tap = { x: 0, y: 0, at: -Infinity };
if (typeof window !== "undefined") window.addEventListener("pointerdown", (e: PointerEvent) => {
  document.querySelectorAll(".fx").forEach((x) => x.remove()); // the learner has moved on
  tap = { x: e.clientX, y: e.clientY, at: performance.now() };
}, { capture: true, passive: true });
/** Where the answer was given: the last tap, otherwise the focused control. */
function place(): { x: number; y: number } {
  const vv = window.visualViewport, w = window.innerWidth, h = vv?.height ?? window.innerHeight;
  const r = performance.now() - tap.at > 900 ? document.activeElement?.getBoundingClientRect() : undefined;
  const p = r && r.width ? { x: r.x + r.width / 2, y: r.y } : tap.at > 0 ? tap : { x: w / 2, y: h / 2 };
  return { x: Math.min(Math.max(p.x, 64), w - 64), y: Math.min(Math.max(p.y, 150), h - 24) };
}

const PETALS = 8;
/** The spiral and the petals of a 花丸, drawn in one stroke each. */
const flower = `<path class="petal-line" pathLength="1" d="${Array.from({ length: PETALS }, (_, i) => {
  const at = (a: number, r: number) => `${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`, a = (i / PETALS) * 2 * Math.PI - Math.PI / 2, b = ((i + 1) / PETALS) * 2 * Math.PI - Math.PI / 2;
  return `${i ? "" : `M${at(a, 29)}`}C${at(a + 0.02, 47)} ${at(b - 0.02, 47)} ${at(b, 29)}`;
}).join("")}"/><path class="spiral" pathLength="1" d="M50 50c3-4 8 0 6 5s-11 6-15 0-1-15 8-16 18 6 17 16-9 17-18 16-18-8-18-19 7-19 16-21"/>`;
export const HANAMARU = `<svg viewBox="0 0 100 100" fill="none" stroke-linecap="round" stroke-linejoin="round">${flower}</svg>`;

/** On the corner of the bubble that says it, beside a corrected word, across from a word's picture, or at the end of the chosen answer, so that the mark never hides what the learner has to read. */
function beside(): { x: number; y: number } | null {
  const bubble = document.querySelector(".talk[data-right] .bubble:not(:has(.say-it))")?.getBoundingClientRect();
  if (bubble?.height && bubble.top > 0) return { x: bubble.right - 34, y: bubble.top + 74 };
  const word = document.querySelector(".correction")?.getBoundingClientRect(), choice = document.querySelector('.choice[data-tone="right"], .choice[data-tone="wrong"]')?.getBoundingClientRect();
  if (word?.height && word.top > 0) return { x: window.innerWidth - 58, y: word.top + 30 + 74 };
  const picture = document.querySelector(".screen-body .word-pic")?.getBoundingClientRect();
  if (picture?.height && picture.top > 0) return { x: window.innerWidth - 74, y: picture.top + picture.height / 2 + 74 };
  if (!choice?.height) return null;
  // A tall choice carries its own text in the middle, so the mark sits on its lower edge.
  return { x: Math.min(choice.right - 26, window.innerWidth - 50), y: (choice.height > 90 ? choice.bottom : choice.top + choice.height / 2) + 74 };
}

function show(kind: "right" | "wrong", at: { x: number; y: number }) {
  if (typeof document === "undefined") return;
  document.querySelectorAll(".fx").forEach((x) => x.remove());
  const el = document.createElement("div"), { x, y } = at;
  el.className = `fx ${kind}`; el.setAttribute("aria-hidden", "true");
  el.style.left = `${x}px`; el.style.top = `${y}px`;
  if (kind === "right") {
    el.innerHTML = HANAMARU;
    // The page's security policy ignores style attributes in markup, so each petal gets its values here.
    for (let i = 0; i < 10; i++) {
      const petal = document.createElement("i");
      petal.style.setProperty("--a", `${i * 36 + 12}deg`); petal.style.setProperty("--d", `${58 + (i % 3) * 16}px`);
      el.append(petal);
    }
  } else el.append(document.createElement("b"));
  document.body.append(el);
  setTimeout(() => el.remove(), kind === "right" ? 1000 : 520);
}

export const feedback = {
  /** `leaving` when the next card is already on its way: the mark then stays where the tap was. */
  answer(right: boolean, leaving = false) {
    if (sounds) audio.effect(right ? "right" : "wrong", streak);
    streak = right ? streak + 1 : 0;
    if (typeof document === "undefined") return;
    const tapped = place(), kind = right ? "right" : "wrong";
    if (leaving) show(kind, tapped); else setTimeout(() => show(kind, beside() ?? tapped), 40);
  },
  /** The end of a session or a test. The screen draws its own celebration. */
  done() { streak = 0; if (sounds) audio.effect("done"); },
};
