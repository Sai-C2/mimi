/** Thin client for the local VOICEVOX Nemo Engine (HTTP). Build time only. */
/** One engine serves one request at a time. Give several addresses, separated by commas, to build faster. */
const ENGINES = (process.env.VOICEVOX_URL ?? "http://127.0.0.1:50121").split(",");
let turn = 0;
export const RATE = 24000;
/** The engine places phonemes on frames of 256 samples (93.75 per second). */
export const FRAME = 256 / RATE;

export type Mora = { text: string; consonant: string | null; consonant_length: number | null; vowel: string; vowel_length: number; pitch: number };
export type Phrase = { moras: Mora[]; accent: number; pause_mora: Mora | null; is_interrogative: boolean };
export type Query = {
  accent_phrases: Phrase[]; speedScale: number; pitchScale: number; intonationScale: number; volumeScale: number;
  prePhonemeLength: number; postPhonemeLength: number; pauseLength: number | null; pauseLengthScale: number;
  outputSamplingRate: number; outputStereo: boolean; kana?: string;
};

async function post(path: string, params: Record<string, string | number | boolean>, body?: unknown): Promise<Response> {
  const url = new URL(path, ENGINES[turn++ % ENGINES.length]);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) throw new Error(`${path} ${JSON.stringify(params)}: HTTP ${res.status} ${await res.text()}`);
  return res;
}
export async function engineVersion(): Promise<string> {
  const versions = new Set(await Promise.all(ENGINES.map(async (e) => (await (await fetch(new URL("/version", e))).json()) as string)));
  return [...versions].join(" and ");
}
export type Speaker = { name: string; speaker_uuid: string; version: string; styles: { name: string; id: number }[] };
export async function speakers(): Promise<Speaker[]> {
  return (await (await fetch(new URL("/speakers", ENGINES[0]))).json()) as Speaker[];
}
export async function audioQuery(text: string, speaker: number): Promise<Query> {
  return (await (await post("/audio_query", { text, speaker })).json()) as Query;
}
/** Accent phrases from AquesTalk-style notation: `'` marks the drop, `/` a phrase, `、` a pause, `_` devoicing, `？` a rise. */
export async function phrasesFromKana(kana: string, speaker: number): Promise<Phrase[]> {
  return (await (await post("/accent_phrases", { text: kana, speaker, is_kana: true })).json()) as Phrase[];
}
/** 16-bit mono WAV. Phrases marked interrogative end in a rise. */
export async function synthesize(query: Query, speaker: number): Promise<Buffer> {
  return Buffer.from(await (await post("/synthesis", { speaker, enable_interrogative_upspeak: true }, query)).arrayBuffer());
}
/** Katakana the engine will say, without accent or devoicing marks. */
export const readingOf = (q: { accent_phrases: Phrase[] }): string => q.accent_phrases.map((p) => p.moras.map((m) => m.text).join("")).join("");
/** The same in AquesTalk-style notation, kept in the lock file for review. */
export const notationOf = (q: { accent_phrases: Phrase[] }): string =>
  q.accent_phrases.map((p, i) => {
    const body = p.moras.map((m, j) => (/[AIUEO]/.test(m.vowel) ? "_" : "") + m.text + (j + 1 === p.accent ? "'" : "")).join("");
    const end = i === q.accent_phrases.length - 1;
    return body + (p.is_interrogative ? "？" : "") + (p.pause_mora ? "、" : end ? "" : "/");
  }).join("");

export type Phone = { p: string; mora: number; start: number; end: number };
/** Phoneme times in seconds from the start of the raw synthesis, on the engine's own frame grid. */
export function timeline(q: Query): Phone[] {
  const out: Phone[] = [];
  let frame = 0;
  const step = (p: string, mora: number, seconds: number) => {
    const n = Math.round((seconds / q.speedScale) / FRAME);
    if (p !== "sil") out.push({ p, mora, start: frame * FRAME, end: (frame + n) * FRAME });
    frame += n;
  };
  step("sil", -1, q.prePhonemeLength);
  let mora = 0;
  for (const phrase of q.accent_phrases) {
    for (const m of phrase.moras) {
      if (m.consonant) step(m.consonant, mora, m.consonant_length ?? 0);
      step(m.vowel, mora, m.vowel_length);
      mora++;
    }
    if (phrase.pause_mora) step("pau", -1, phrase.pause_mora.vowel_length);
  }
  return out;
}
