/** One outline family, 24px grid, 1.75 stroke. */
const P = {
  close: "M6 6l12 12M18 6L6 18",
  back: "M15 5l-7 7 7 7",
  chevron: "M9 5l7 7-7 7",
  check: "M5 12.5l4.5 4.5L19 7.5",
  cross: "M7 7l10 10M17 7L7 17",
  replay: "M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4v4h4",
  stop: "M7 7h10v10H7z",
  loop: "M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4",
  mic: "M12 4a2.5 2.5 0 0 0-2.5 2.5v5a2.5 2.5 0 0 0 5 0v-5A2.5 2.5 0 0 0 12 4zM6 11.5a6 6 0 0 0 12 0M12 17.5V21",
  flag: "M6 21V4.5M6 5h11l-2.5 4L17 13H6",
  share: "M12 15V3.5M8 7l4-3.8L16 7M7 11H5.5v9.5h13V11H17",
  addSquare: "M5 7.5A2.5 2.5 0 0 1 7.5 5h9A2.5 2.5 0 0 1 19 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 16.5zM12 8.5v7M8.5 12h7",
  download: "M12 4v11M8 11.5l4 4 4-4M5 20h14",
  restore: "M12 15V4M8 7.5l4-4 4 4M5 20h14",
  today: "M6 4.5v3M18 4.5v3M4.5 6h15v14h-15zM4.5 10.5h15",
  chart: "M5 20V11M12 20V5M19 20v-6",
  gear: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8v4.4M9 14.8v4.4",
  wave: "M7 9a4.2 4.2 0 0 1 0 6M11 6a8.4 8.4 0 0 1 0 12",
  slow: "M12 7.5V12l3 2M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16",
  pencil: "M5 19l1-4L16.5 4.5l3 3L9 18l-4 1z",
  copy: "M9 9h10.5v10.5H9zM15 9V4.5H4.5V15H9",
  info: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 11v5M12 8v.2",
  warn: "M12 4.5L3.5 19h17zM12 10v4.2M12 16.6v.2",
  erase: "M9 6h11v12H9l-5.5-6zM11.5 9.5l5 5M16.5 9.5l-5 5",
  keys: "M3.5 6.5h17v11h-17zM7 10h.2M10.3 10h.2M13.6 10h.2M16.9 10h.2M8 14h8",
  plane: "M4 13l16-8-6 15-3-6z",
} as const;
export type IconName = keyof typeof P;
export function Icon({ name, class: c = "" }: { name: IconName; class?: string }) {
  return <svg class={`icon ${c}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={P[name]} /></svg>;
}
/** The Mimi mark: two offset sound arcs. */
export function Mark({ size = 40 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="5"><path d="M17 15a12.5 12.5 0 0 1 0 18" /><path d="M27 8.5a21.5 21.5 0 0 1 0 27" /></svg>;
}
