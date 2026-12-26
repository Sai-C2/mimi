/** Shape of content/reference/*.json. */
export type JmEntry = {
  seq: number;
  kanji: { text: string; info: string[] }[];
  kana: { text: string; noKanji: boolean; onlyFor: string[]; info: string[]; common: string[] }[];
  senses: { gloss: string[]; pos: string[]; misc: string[]; onlyKanji: string[]; onlyKana: string[]; source: { lang: string; text: string; wasei: boolean }[] }[];
};
export type KanjiRef = { on: string[]; kun: string[] };
export type CedictRef = { trad: string; simp: string; pinyin: string; english: string[] };
export type N5Ref = { written: string; reading: string; meaning: string };
export type Meta = { name: string; version: string; licence: string; source: string; sha256: string; retrieved: string };
export type Refs = {
  jmdict: Record<string, JmEntry>; kanjidic: Record<string, KanjiRef>;
  cedict: CedictRef[]; /** Chinese words that were looked up, found or not. */ cedictAsked: string[];
  unihan: Record<string, string[]>; n5: N5Ref[];
};
