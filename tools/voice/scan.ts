/** Tries lengths for the trained sound of one pair and voice and prints what each measures. Run: npx tsx tools/voice/scan.ts voicing-1 f1 40,60,80 */
import { VOICES } from "../../content/source/voices.ts";
import { pairRows } from "../content/source.ts";
import { closureMs, laterMs, moraOf, murmurMs, voicingLagMs, type Clip } from "./contrast.ts";
import { readWav, trim } from "./dsp.ts";
import { audioQuery, phrasesFromKana, RATE, synthesize, timeline, type Phrase } from "./engine.ts";
import { alignPair, MARGIN, pairNotation } from "./plan.ts";

const [ids, voices, lengths] = [process.argv[2]!, process.argv[3]!, process.argv[4]!].map((s) => s.split(",")) as [string[], string[], string[]];
for (const p of pairRows().filter((r) => ids.includes(r.id))) for (const v of voices) for (const side of ["a", "b"] as const) {
  const style = VOICES[v]!.style, q = await audioQuery(p[side].kana, style), [a, b] = await Promise.all([p.a, p.b].map((w) => phrasesFromKana(pairNotation(w.kana, w.accent), style)));
  const slot = alignPair(p.contrast, a!, b!, p.a.accent === p.b.accent)[side];
  if (!slot) continue;
  const mine = side === "a" ? a! : b!, later = p.contrast === "long" || p.contrast === "nasal";
  Object.assign(q, { prePhonemeLength: 0.12, postPhonemeLength: 0.2 });
  const out: string[] = [], render = async (phrases: Phrase[]): Promise<Clip> => {
    q.accent_phrases = phrases;
    const t = timeline(q), cut = trim(readWav(await synthesize(q, style)).pcm, RATE, MARGIN.lead, MARGIN.tail, t[0]!.start, t.at(-1)!.end);
    return { pcm: cut.pcm, rate: RATE, phones: t.map((x) => [x.p, x.mora, x.start - cut.offset, x.end - cut.offset]) };
  };
  const other = later ? await render(side === "a" ? b! : a!) : null;
  for (const ms of [slot.get() * 1000, ...lengths.map(Number)]) {
    slot.set(ms / 1000);
    const c = await render(mine);
    out.push(`${Math.round(ms)}:${later ? (side === "a" ? laterMs(c, other!) : laterMs(other!, c)) : p.contrast === "voicing" ? -voicingLagMs(c) : p.contrast === "ra-na" ? murmurMs(c, side === "a" ? "r" : "n") : closureMs(c, moraOf(c, "cl"))}`);
  }
  console.log(p.id, v, p[side].kana, out.join("  "));
}
