/** Measures every VOICEVOX Nemo voice on the same sentences and writes evidence/audio/VOICES.md. Run: npx tsx tools/voice/voices.ts */
import { writeFileSync } from "node:fs";
import { VOICES, VOICE_ENGINE } from "../../content/source/voices.ts";
import { bandLevel, bounds, loudness, mean, median, pitchTrack, readWav, round, sd } from "./dsp.ts";
import { audioQuery, engineVersion, readingOf, speakers, synthesize, type Speaker } from "./engine.ts";

const TEXTS = [
  "海で泳ぎます。それから、レストランで魚を食べます。",
  "駅の中に銀行があります。",
  "この小さいかばんはとても軽いです。",
  "ホテルに電話してください。",
  "毎朝、公園を走ります。",
  "今日は忙しい？",
];
const moraCount = (kana: string) => [...kana].filter((c) => !"ァィゥェォャュョヮ".includes(c)).length;

/** Average spectrum shape in 18 bands, level removed: a rough picture of a voice's colour, independent of pitch and volume. */
const EDGES = Array.from({ length: 19 }, (_, i) => 700 * (10 ** ((mel(200) + ((mel(8000) - mel(200)) * i) / 18) / 2595) - 1));
function mel(f: number): number { return 2595 * Math.log10(1 + f / 700); }
function colour(pcm: Float32Array, rate: number): number[] {
  const { start, end } = bounds(pcm, rate, 25), frames: number[][] = [];
  for (let t = start / rate; t + 0.03 < end / rate; t += 0.04) frames.push(EDGES.slice(1).map((hi, i) => bandLevel(pcm, rate, t, t + 0.03, EDGES[i]!, hi)));
  const top = Math.max(...frames.map(mean)), loud = frames.filter((f) => mean(f) > top - 20), bands = EDGES.slice(1).map((_, i) => mean(loud.map((f) => f[i]!))), level = mean(bands);
  return bands.map((b) => b - level);
}
const distance = (a: number[], b: number[]) => Math.sqrt(mean(a.map((x, i) => (x - b[i]!) ** 2)));

type Row = { s: Speaker; style: number; role: [string, (typeof VOICES)[string]] | undefined; f0: number; spread: number; rate: number; loud: number; shapes: number[][] };
const all = await speakers(), rows: Row[] = [];
for (const s of all) {
  const style = s.styles[0]!.id, hz: number[] = [], rates: number[] = [], loud: number[] = [], shapes: number[][] = [];
  for (const text of TEXTS) {
    const q = await audioQuery(text, style), { pcm, rate } = readWav(await synthesize(q, style)), b = bounds(pcm, rate);
    hz.push(...pitchTrack(pcm, rate).map((p) => p.hz));
    const pauses = q.accent_phrases.reduce((t, p) => t + (p.pause_mora?.vowel_length ?? 0), 0);
    rates.push(moraCount(readingOf(q)) / ((b.end - b.start) / rate - pauses));
    loud.push(loudness(pcm, rate));
    shapes.push(colour(pcm, rate));
  }
  const logs = hz.map((h) => 12 * Math.log2(h / 100));
  rows.push({ s, style, role: Object.entries(VOICES).find(([, v]) => v.style === style), f0: median(hz), spread: sd(logs), rate: mean(rates), loud: mean(loud), shapes });
}
const uuids = new Set(rows.map((r) => r.s.speaker_uuid)), five = rows.filter((r) => ["f1", "f2", "m1", "m2", "held"].includes(r.role?.[0] ?? ""));
if (uuids.size !== all.length || five.length !== 5) throw new Error("the five voices are not five different speakers");
const names: Record<string, string> = { 女声: "female", 男声: "male" };
const table = rows.map((r) => `| \`${r.role?.[0] ?? "-"}\` | ${r.s.name} (${names[r.s.name.slice(0, 2)]}) | ${r.style} | \`${r.s.speaker_uuid}\` | ${round(r.f0, 0)} | ${round(r.spread, 1)} | ${round(r.rate, 1)} | ${round(r.loud, 1)} | ${r.role?.[1].use ?? "not used"} |`);
const avg = (r: Row, pick: number[]) => r.shapes[0]!.map((_, b) => mean(pick.map((t) => r.shapes[t]![b]!)));
/** The same voice on two halves of the sentences: how much the measure moves with the words alone. */
const self = five.map((r) => distance(avg(r, [0, 2, 4]), avg(r, [1, 3, 5]))), whole = TEXTS.map((_, i) => i);
const colours = five.flatMap((a, i) => five.slice(i + 1).map((b) => ({ pair: `${a.role![0]} / ${b.role![0]}`, d: distance(avg(a, whole), avg(b, whole)) }))).sort((x, y) => x.d - y.d);
const gaps = five.map((a) => ({ a, near: five.filter((b) => b !== a).sort((x, y) => Math.abs(Math.log2(x.f0 / a.f0)) - Math.abs(Math.log2(y.f0 / a.f0)))[0]! }));
writeFileSync(new URL("../../evidence/audio/VOICES.md", import.meta.url), `# Voices

**No human has listened to these voices yet.** Everything below was measured by \`tools/voice/voices.ts\` from ${VOICE_ENGINE} (reported version ${await engineVersion()}, voice library ${all[0]!.version}). Numbers can show that voices differ. They cannot show that a voice sounds natural or pleasant.

## Result

Five separate speakers are available for the minimal pairs. Four train the ear (\`f1\`, \`f2\`, \`m1\`, \`m2\`). The fifth (\`held\`) is used only for the day 0 and day 15 pair tests. Three more speak only in the two unseen dialogues.

| Key | Engine name | Style id | Speaker uuid | Median pitch (Hz) | Pitch spread (semitones, SD) | Speed (morae/s, pauses out) | Raw loudness (LUFS) | Use |
|---|---|---:|---|---:|---:|---:|---:|---|
${table.join("\n")}

Same ${TEXTS.length} sentences for every voice, engine defaults, before level matching. Shipped clips are all brought to about −18 LUFS.

## Are the five different enough?

- ${uuids.size} speakers, ${uuids.size} different speaker uuids. The five pair voices are five separate voice libraries, not styles of one. VOICEVOX Nemo does not name the people behind them.
- Pitch of the five: ${five.map((r) => `${r.role![0]} ${round(r.f0, 0)} Hz`).join(", ")}.
- Closest neighbour by pitch: ${gaps.map(({ a, near }) => `${a.role![0]} and ${near.role![0]} ${round(Math.abs(12 * Math.log2(a.f0 / near.f0)), 1)} semitones`).join("; ")}.
- \`f2\` and \`held\` have almost the same pitch, so pitch alone does not separate them. Voice colour does: average spectrum shape (18 bands, 200–8000 Hz, level removed) differs by ${round(colours.find((c) => /f2.*held|held.*f2/.test(c.pair))!.d, 1)} dB between them. One voice compared with itself on other sentences differs by ${round(Math.min(...self), 1)}–${round(Math.max(...self), 1)} dB.
- All pairs by voice colour, closest first: ${colours.map((c) => `${c.pair} ${round(c.d, 1)}`).join(", ")} dB.
- \`m1\` is the fastest voice at ${round(five.find((r) => r.role![0] === "m1")!.rate, 1)} morae per second. It speaks Li's lines in every dialogue. Clips stay at the natural 1.0 speed, and each dialogue line also has a 0.75 version.
- \`held\` is a female voice. The held-out test therefore checks a new speaker, not a new gender.

## Still open

- A person should listen to all five and confirm they are clear and sound like different people.
- They are synthetic voices. The spec (section 4) already calls this a compromise.
`);
console.log(table.join("\n"));
