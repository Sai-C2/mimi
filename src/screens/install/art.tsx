/** Original line drawings, same outline family as the icons. Decorative: the step text says everything. */
import type { ComponentChildren } from "preact";

const Art = ({ w, h, x = 0, children }: { w: number; h: number; x?: number; children: ComponentChildren }) =>
  <svg class="art" viewBox={`${x} 0 ${w} ${h}`} aria-hidden="true" focusable="false">{children}</svg>;
/** The share glyph, drawn on a 24 grid with its centre at (x, y). */
const Share = ({ x, y, class: c = "hi" }: { x: number; y: number; class?: string }) =>
  <path class={c} transform={`translate(${x - 12} ${y - 12})`} d="M12 15V3.5M8 7l4-3.8L16 7M7 11H5.5v9.5h13V11H17" />;

/** The bottom of a phone showing a browser toolbar with the Share button marked. */
export function ShareArt() {
  return (
    <Art x={19} w={86} h={92}>
      <path class="fill" d="M20 2v72a14 14 0 0 0 14 14h56a14 14 0 0 0 14-14V2" />
      <path class="soft" d="M32 12h44M32 21h56M32 30h34" />
      <path class="soft" d="M20 45h84" />
      <circle class="tint" cx="62" cy="62" r="15" />
      <Share x={62} y={61} />
      <path class="soft" d="M38 57.5l-4.5 4.5 4.5 4.5M86.5 58h7v7h-7zM89 55.5h7v7" />
      <path class="soft" d="M52 82.5h20" />
    </Art>
  );
}
/** The share sheet with the "Add to Home Screen" row marked. */
export function AddArt() {
  return (
    <Art x={19} w={86} h={92}>
      <path class="soft" d="M20 90V10M104 90V10" />
      <path class="fill" d="M20 90V22a10 10 0 0 1 10-10h64a10 10 0 0 1 10 10v68" />
      <path class="soft" d="M55 18h14" />
      <path class="soft" d="M30 32h34M88 29h6v6h-6z" />
      <rect class="tint" x="24" y="42" width="76" height="22" rx="6" />
      <path d="M30 53h42" />
      <path class="hi" d="M83 48.5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2zM88.5 49v6M85.5 52h6" />
      <path class="soft" d="M30 74h28M88 71h6v6h-6zM30 88h22" />
    </Art>
  );
}
/** A Home Screen with the Mimi icon in place. */
export function HomeArt() {
  const slots = [[31, 14], [53, 14], [75, 14], [31, 36], [75, 36], [31, 58]];
  return (
    <Art x={19} w={86} h={92}>
      <path class="fill" d="M20 90V16A14 14 0 0 1 34 2h56a14 14 0 0 1 14 14v74" />
      {slots.map(([x, y]) => <rect key={`${x}.${y}`} class="soft" x={x} y={y} width="17" height="17" rx="4.5" />)}
      <rect class="solid" x="49" y="32" width="25" height="25" rx="6.5" />
      <g class="on" transform="translate(50.5 33) scale(.46)" stroke-width="5"><path d="M17 15a12.5 12.5 0 0 1 0 18" /><path d="M27 8.5a21.5 21.5 0 0 1 0 27" /></g>
    </Art>
  );
}
/** A printed question sheet and a pencil. */
export function PaperArt() {
  return (
    <Art w={72} h={72}>
      <path class="fill" d="M12 6h32l12 12v48H12z" />
      <path d="M44 6v12h12" />
      <circle cx="21" cy="29" r="2.5" /><path class="soft" d="M28 29h18" />
      <circle class="solid" cx="21" cy="40" r="3" /><path class="soft" d="M28 40h13" />
      <circle cx="21" cy="51" r="2.5" /><path class="soft" d="M28 51h9" />
      <path class="hi fill" d="M42 58l2.5-8L60 34.5l5.5 5.5L50 55.5z" />
    </Art>
  );
}
/** The side of an iPhone: the ring switch and the volume buttons. */
export function SilentArt() {
  return (
    <Art w={72} h={96}>
      <path class="fill" style={{ stroke: "none" }} d="M71 2H30a14 14 0 0 0-14 14v79h55z" />
      <path d="M71 2H30a14 14 0 0 0-14 14v79" />
      <path class="soft" d="M71 9H31a8 8 0 0 0-8 8v78" />
      <rect class="tint" x="2" y="19" width="19" height="20" rx="6" />
      <path class="hi" d="M12 24v10M12 48v14M12 69v14" />
    </Art>
  );
}
