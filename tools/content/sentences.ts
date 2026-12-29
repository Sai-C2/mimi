/**
 * Every sound the app needs, as plain data for the audio build.
 * `npx tsx tools/content/sentences.ts` prints the list as JSON.
 */
import { pathToFileURL } from "node:url";
import { RECORDINGS } from "../../content/source/recordings.ts";
import { fillGap, pairRows, parseRuby, segsJa, segsKana, sources, wordRows } from "./source.ts";

export type AudioItem = {
  /** Manifest key. */ id: string;
  /** Key of VOICES in content/source/voices.ts (pairs), SPEECH_VOICES in speech.ts or SPEAKERS in recordings.ts. */ voiceKey: string;
  /** What to say, kanji, no spaces. */ text: string;
  /** Stored reading, spaces between phrases. Compare with readingsMatch(). */ kana: string;
  speed: number;
  /** Minimal pairs only: mora after which the pitch drops, 0 = flat. */ accent?: number;
  /** A real person: file in content/source/recordings. */ recording?: string;
};

/** Real people where a good recording exists. Other words have two computer voices: the woman the owner picked, and s3 for odd entries or s2 for even ones. */
export const wordVoices = (id: string): string[] => RECORDINGS[id]?.map((r) => r.by) ?? ["s1", Number(id.slice(1)) % 2 ? "s3" : "s2"];
export const PAIR_VOICES = ["f1", "f2", "m1", "m2", "held"];
export const SLOW = 0.75;

export function allAudioItems(): AudioItem[] {
  const out: AudioItem[] = [];
  const add = (id: string, voiceKey: string, ruby: string, speed = 1) => {
    const segs = parseRuby(ruby);
    out.push({ id, voiceKey, text: segsJa(segs), kana: segsKana(segs), speed });
  };
  for (const w of wordRows()) {
    for (const v of wordVoices(w.id)) {
      add(`word/${w.id}/${v}`, v, w.ruby);
      const recording = RECORDINGS[w.id]?.find((r) => r.by === v)?.file;
      if (recording) out.at(-1)!.recording = recording;
    }
    add(`example/${w.id}`, "s1", w.example);
    const say = sources.sayModel[w.id];
    if (say) add(`say/${w.id}`, "s1", say.ja);
  }
  for (const d of [...sources.dialogues, ...sources.tests]) {
    const training = sources.dialogues.includes(d);
    d.lines.forEach((l, i) => {
      const voice = d.speakers[l.s]!.voice;
      add(`line/${d.id}/${i}`, voice, l.ja);
      if (training) add(`slow/${d.id}/${i}`, voice, l.ja, SLOW);
    });
    const cast = Object.values(d.speakers).map((s) => s.voice);
    d.gaps.forEach((g, i) => add(`gap/${d.id}/${i}`, cast[i % cast.length]!, fillGap(g)));
    d.grammar?.examples.forEach((g, i) => add(`gram/${d.id}/${i}`, cast[i % cast.length]!, g.ja));
  }
  for (const p of pairRows()) for (const side of ["a", "b"] as const) for (const v of PAIR_VOICES)
    out.push({ id: `pair/${p.id}/${side}/${v}`, voiceKey: v, text: p[side].written, kana: p[side].kana, speed: 1, accent: p[side].accent });
  add("check/hello", "s1", "こんにちは");
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(allAudioItems(), null, 1));
