/**
 * npx tsx tools/pictures/build.ts <folder of the npm package @iconify-json/fluent-emoji-flat 1.2.6>
 * Writes one small SVG per picture to public/p/. Most are Fluent Emoji Flat by Microsoft (MIT); the calendars and the two boxes are drawn here.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXTRA_PICTURES, WORD_PICTURES } from "../../src/ui/pictures.ts";

const icons = (JSON.parse(readFileSync(join(process.argv[2]!, "icons.json"), "utf8")) as { icons: Record<string, { body: string }>; aliases?: Record<string, { parent: string }> });
const wrap = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${body}</svg>\n`;
const calendar = (inside: string) => `<rect x="3" y="5" width="26" height="24" rx="4" fill="#e4e6e4"/><path fill="#d3543c" d="M3 9a4 4 0 0 1 4-4h18a4 4 0 0 1 4 4v4H3z"/><path stroke="#6b706d" stroke-width="2.4" stroke-linecap="round" d="M10 3v4.5M22 3v4.5"/>${inside}`;
const word = (t: string, colour: string) => `<text x="16" y="25" text-anchor="middle" font-family="-apple-system, system-ui, Arial, sans-serif" font-size="10" font-weight="700" fill="${colour}">${t}</text>`;
const days = (fill: (i: number) => string) => Array.from({ length: 10 }, (_, i) => `<rect x="${5.6 + (i % 5) * 4.4}" y="${16 + Math.floor(i / 5) * 5.6}" width="3.2" height="3.8" rx="0.9" fill="${fill(i)}"/>`).join("");
const OWN: Record<string, string> = {
  "own-saturday": calendar(word("Sat", "#2f6fae")), "own-sunday": calendar(word("Sun", "#c2432b")),
  "own-yesterday": calendar(`${days((i) => (i === 5 ? "#e8a33d" : i === 6 ? "#7c827f" : "#c3c8c5"))}`),
  "own-every-day": calendar(days(() => "#e8a33d")),
  "own-behind": `<circle cx="21.5" cy="11" r="7.5" fill="#e8a33d"/><path fill="#1f7a66" d="M3 13h20v16H3z"/><path fill="#2f9680" d="M3 13h20v4.5H3z"/>`,
  "own-inside": `<path fill="#12594a" d="M4 10h24v18H4z"/><circle cx="16" cy="16.5" r="7" fill="#e8a33d"/><path fill="#1f7a66" d="M4 19h24v10H4z"/><path fill="#2f9680" d="M1.5 8.5 7 5l2 5-5 3zM30.500 8.500 25 5l-2 5 5 3z"/>`,
};
const dir = new URL("../../public/p/", import.meta.url), names = new Set([...Object.values(WORD_PICTURES), ...EXTRA_PICTURES]), missing: string[] = [];
mkdirSync(dir, { recursive: true });
for (const f of readdirSync(dir)) rmSync(new URL(f, dir));
let bytes = 0;
for (const n of names) {
  const body = OWN[n] ?? icons.icons[n]?.body ?? icons.icons[icons.aliases?.[n]?.parent ?? ""]?.body;
  if (!body) { missing.push(n); continue; }
  const svg = wrap(body.replace(/(\d+\.\d{2})\d+/g, "$1")); bytes += svg.length; writeFileSync(new URL(`${n}.svg`, dir), svg);
}
console.log(`${names.size - missing.length} pictures, ${(bytes / 1000).toFixed(0)} kB`);
if (missing.length) { console.error("missing:", missing.join(" ")); process.exit(1); }
