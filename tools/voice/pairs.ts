/** Prints the measured contrast of every pair and voice. Run: npx tsx tools/voice/pairs.ts [pair id prefix] */
import { readFileSync } from "node:fs";
import { PAIR_VOICES } from "../content/sentences.ts";
import { pairRows } from "../content/source.ts";
import { decodeMp3, RATE } from "./codec.ts";
import { measure, type Clip } from "./contrast.ts";
import type { Lock } from "./plan.ts";

const root = new URL("../../", import.meta.url), lock = JSON.parse(readFileSync(new URL("tools/voice/lock.json", root), "utf8")) as Lock;
const clip = async (id: string): Promise<Clip> => { const l = lock.items[id]!; return { pcm: await decodeMp3(readFileSync(new URL(`public/${l.file}`, root))), rate: RATE }; };
for (const p of pairRows()) {
  if (!p.id.startsWith(process.argv[2] ?? "")) continue;
  const cells = await Promise.all(PAIR_VOICES.map(async (v) => {
    const m = measure(p.contrast, await clip(`pair/${p.id}/a/${v}`), await clip(`pair/${p.id}/b/${v}`), p.a.kana[0] !== p.b.kana[0]);
    return `${v} ${m.a}→${m.b}${m.ok ? "" : " WEAK"}`;
  }));
  console.log(`${p.id} ${p.a.kana}/${p.b.kana}  ${cells.join("  ")}`);
}
