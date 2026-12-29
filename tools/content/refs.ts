/**
 * `npm run refs`: copies the excerpts the content checks need out of the full datasets into content/reference/.
 * The datasets stay outside the repository. Paths come from the environment:
 *   JMDICT_DB, CEDICT_JSON, UNIHAN_DB, N5_CSV
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { CHINESE } from "../../content/source/words.ts";
import { COUNTERS } from "../../content/source/notes.ts";
import type { CedictRef, JmEntry, KanjiRef, N5Ref } from "./refs-types.ts";
import { hasKanji, noteRows, pairRows, parseRuby, segsJa, wordRows } from "./source.ts";

const env = process.env;
const JMDICT = env.JMDICT_DB ?? "/opt/data/x-jamdict_data/jamdict_data-1.5/jamdict_data/jamdict.db";
const CEDICT = env.CEDICT_JSON ?? "/opt/data/x-cedict-json/package/cedict.json";
const UNIHAN = env.UNIHAN_DB ?? "/opt/data/x-mandel59-mojidata/package/dist/moji.db";
const N5 = env.N5_CSV ?? "/home/user/jamsinclair/open-anki-jlpt-decks/src/n5.csv";
const OUT = new URL("../../content/reference/", import.meta.url);

const retrieved = new Date().toISOString().slice(0, 10);
const sha = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
mkdirSync(OUT, { recursive: true });
/** Data one row per line, so a diff shows which record changed. */
const save = (name: string, meta: object, data: Record<string, unknown> | unknown[]) => {
  const rows = Array.isArray(data)
    ? `[\n${data.map((d) => JSON.stringify(d)).join(",\n")}\n]`
    : `{\n${Object.entries(data).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}`;
  writeFileSync(new URL(`${name}.json`, OUT), `{"meta":${JSON.stringify(meta, null, 1)},\n"data":${rows}}\n`);
  console.log(`${name}.json  ${Array.isArray(data) ? data.length : Object.keys(data).length} records`);
};

/* ── What the course uses ── */
const PROBES = ["易", "便宜", "心中"];
const words = wordRows().map((w) => segsJa(parseRuby(w.ruby)));
const notes = noteRows();
const pairs = pairRows().flatMap((p) => [p.a.base, p.b.base]);
const lookup = new Set([...words, ...pairs, ...PROBES, "放心"]);
const kanji = new Set([...words, ...PROBES].join("").split("").filter(hasKanji));

/* ── JMdict and KANJIDIC2 ── */
const jm = new DatabaseSync(JMDICT, { readOnly: true });
const col = (sql: string, ...a: (string | number)[]) => jm.prepare(sql).all(...a).map((r) => Object.values(r)[0] as string);
const seqs = new Set<number>([...notes.map((n) => n.seq), ...Object.values(COUNTERS).map((c) => c.seq)]);
for (const w of lookup) for (const table of ["Kanji", "Kana"])
  for (const s of col(`SELECT idseq FROM ${table} WHERE text = ?`, w)) seqs.add(Number(s));
const jmEntry = (seq: number): JmEntry => ({
  seq,
  kanji: jm.prepare("SELECT ID, text FROM Kanji WHERE idseq = ? ORDER BY ID").all(seq).map((k) => ({ text: k.text as string, info: col("SELECT text FROM KJI WHERE kid = ?", k.ID as number) })),
  kana: jm.prepare("SELECT ID, text, nokanji FROM Kana WHERE idseq = ? ORDER BY ID").all(seq).map((k) => ({
    text: k.text as string, noKanji: Boolean(k.nokanji), onlyFor: col("SELECT text FROM KNR WHERE kid = ?", k.ID as number),
    info: col("SELECT text FROM KNI WHERE kid = ?", k.ID as number), common: col("SELECT text FROM KNP WHERE kid = ?", k.ID as number),
  })),
  senses: jm.prepare("SELECT ID FROM Sense WHERE idseq = ? ORDER BY ID").all(seq).map((s) => {
    const id = s.ID as number;
    return {
      gloss: col("SELECT text FROM SenseGloss WHERE sid = ? AND lang = 'eng'", id), pos: col("SELECT text FROM pos WHERE sid = ?", id), misc: col("SELECT text FROM misc WHERE sid = ?", id),
      onlyKanji: col("SELECT text FROM stagk WHERE sid = ?", id), onlyKana: col("SELECT text FROM stagr WHERE sid = ?", id),
      source: jm.prepare("SELECT lang, text, wasei FROM SenseSource WHERE sid = ?").all(id).map((x) => ({ lang: x.lang as string, text: (x.text as string) ?? "", wasei: Boolean(x.wasei) })),
    };
  }),
});
/** The files in jamdict-data 1.5 name CC BY-SA 3.0. The Group's present statement says 4.0 and replaces the earlier ones. */
const EDRDG = "CC BY-SA 4.0. The dataset of April 2021 was released under CC BY-SA 3.0";
save("jmdict", {
  name: "JMdict (excerpt)", version: "as packaged in jamdict-data 1.5, compiled 17 April 2021", dataset: "jamdict.db", sha256: sha(JMDICT), retrieved,
  source: "https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project", licence: EDRDG, licenceUrl: "https://www.edrdg.org/edrdg/licence.html",
  convention: "JMdict's default source language is English and ordinary English loans carry no language tag, so a katakana loanword without a tag is recorded as English.",
}, Object.fromEntries([...seqs].sort((a, b) => a - b).map((s) => [s, jmEntry(s)])));

save("kanjidic2", {
  name: "KANJIDIC2 (excerpt)", version: "as packaged in jamdict-data 1.5, compiled 17 April 2021", sha256: sha(JMDICT), retrieved,
  source: "https://www.edrdg.org/wiki/index.php/KANJIDIC_Project", licence: EDRDG, licenceUrl: "https://www.edrdg.org/edrdg/licence.html",
}, Object.fromEntries([...kanji].sort().map((k): [string, KanjiRef] => {
  const read = (type: string) => col("SELECT r.value FROM reading r JOIN rm_group g ON r.gid = g.ID JOIN character c ON g.cid = c.ID WHERE c.literal = ? AND r.r_type = ?", k, type);
  return [k, { on: read("ja_on"), kun: read("ja_kun") }];
})));

/* ── CC-CEDICT ── */
const zh = Object.values(CHINESE);
const wanted = new Set([...zh.flatMap((z) => [z.simp, z.trad]), ...PROBES, "放心"]);
type Raw = { traditional: string; simplified: string; pinyin: string; english: string[] };
const cedict = (JSON.parse(readFileSync(CEDICT, "utf8")) as Raw[]).filter((e) => wanted.has(e.simplified) || wanted.has(e.traditional));
save("cedict", {
  name: "CC-CEDICT (excerpt)", version: "npm cedict-json 1.3.20251213", sha256: sha(CEDICT), retrieved,
  source: "https://www.mdbg.net/chinese/dictionary?page=cc-cedict", licence: "CC BY-SA 4.0",
  asked: [...wanted].sort(), note: "Every record whose simplified or traditional form was asked for. A word in `asked` without a record has no CC-CEDICT entry.",
}, cedict.map((e): CedictRef => ({ trad: e.traditional, simp: e.simplified, pinyin: e.pinyin, english: e.english })));

/* ── Unihan ── */
const uh = new DatabaseSync(UNIHAN, { readOnly: true });
const chars = [...new Set([...zh.flatMap((z) => [...z.trad]), ...PROBES.join("")])].sort();
save("unihan", {
  name: "Unihan kCantonese (excerpt)", version: "Unicode 18.0.0, npm @mandel59/mojidata 1.9.3", sha256: sha(UNIHAN), retrieved,
  source: "https://www.unicode.org/Public/18.0.0/ucd/Unihan.zip", licence: "Unicode License v3",
}, Object.fromEntries(chars.map((c) => [c, uh.prepare("SELECT value FROM unihan_each_kCantonese WHERE UCS = ? ORDER BY i").all(c).map((r) => r.value as string)])));

/* ── Open N5 list ── */
const csv = (line: string) => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] ?? m[2] ?? "").replace(/""/g, '"'));
const n5 = readFileSync(N5, "utf8").trim().split(/\r?\n/).slice(1).map(csv);
save("n5", {
  name: "Open N5 vocabulary list", version: "open-anki-jlpt-decks commit 1ad66734417aca9dbcca6b2d5ee440cb13ab3ba0, src/n5.csv", sha256: sha(N5), retrieved,
  source: "https://github.com/jamsinclair/open-anki-jlpt-decks", licence: "MIT (repository). Its words come from the JLPT lists of tanos.co.uk by Jonathan Waller",
  note: "JLPT publishes no official vocabulary list. This one is a community estimate.",
}, n5.map(([written, reading, meaning]): N5Ref => ({ written: written!, reading: reading!, meaning: meaning! })));
