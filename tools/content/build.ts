/** `npm run content`: authored source + dictionary excerpts -> public/course.json, and the sheets for the second reviewer in content/reviews. */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { CLEARER_NOTES, NAMES } from "../../content/source/notes.ts";
import { ALSO_READ, CHINESE, CLEARER, NO_CANTONESE } from "../../content/source/words.ts";
import type { Course, Dialogue, Entry, Gap, Line, Pair, Seg, Sentence, Token } from "../../src/types.ts";
import { SPEECH_MODEL } from "../../content/source/speech.ts";
import { VOICE_ENGINE, VOICES } from "../../content/source/voices.ts";
import { analyser, type Analyser } from "./analyse.ts";
import { analyseSentence, type WordUse } from "./gate.ts";
import { conjugate, hasGloss, isRareReading, kunStems, mandarinReadings, posLabel, readingsOf, sameKana, soundsInWord, writes } from "./jm.ts";
import { exceptionReason, makeLexicon, type Lexicon } from "./lexicon.ts";
import { loadRefs } from "./refs-load.ts";
import { loadReviews, printPending, printSheet, reviewChecks, reviewState, sheetItems, type ReviewFile } from "./review.ts";
import type { JmEntry, Refs } from "./refs-types.ts";
import { fillGap, hasKanji, pairRows, parseRuby, segsJa, segsKana, sources, wordRows, type DialogueSource, type WordRow } from "./source.ts";
import { RECORDINGS, SPEAKERS } from "../../content/source/recordings.ts";
import { wordVoices } from "./sentences.ts";

export const SOURCE_REF = "Written by Claude (Opus 5.6), 2026-12-26";
const LANG: Record<string, string> = { eng: "English", ger: "German", fre: "French", dut: "Dutch", por: "Portuguese", ita: "Italian", spa: "Spanish", rus: "Russian", tib: "Tibetan", chi: "Chinese", kor: "Korean" };
const out = new URL("../../public/course.json", import.meta.url), reviews = new URL("../../content/reviews/", import.meta.url);

type Ctx = { refs: Refs; lex: Lexicon; an: Analyser; reviews: ReviewFile | undefined };

/** Words of a sentence as tappable tokens. Verb endings stay with their verb. */
function tokens(segs: Seg[], ja: string, ctx: Ctx): Token[] {
  const morphs = ctx.an(ja);
  const uses = analyseSentence(morphs, ctx.lex).words;
  // Extend each word over the endings that belong to it.
  const spans = uses.map((u) => {
    let to = u.to;
    const suru = u.word.kind === "course" && !/[るうくぐすつぬぶむ]$/.test(u.key);
    for (const m of morphs) {
      if (m.at !== to) continue;
      const verbal = /^(動詞|形容詞)$/.test(morphs.filter((x) => x.at < m.at).at(-1)?.pos ?? "") || to > u.to;
      if (m.pos === "助動詞" && verbal && m.text !== "です" && m.text !== "だ" && m.text !== "な") to += m.text.length;
      else if (m.pos === "助詞" && m.pos1 === "接続助詞" && verbal) to += m.text.length;
      else if (suru && to === u.to && m.base === "する") to += m.text.length;
    }
    return { ...u, to };
  }).reduce<(WordUse & { to: number })[]>((all, u) => (all.length && u.from < all.at(-1)!.to ? all : [...all, u]), []);
  const cuts = new Set(spans.flatMap((s) => [s.from, s.to]));
  const result: { token: Token; from: number }[] = [];
  let at = 0;
  const push = (seg: Seg) => {
    const span = spans.find((s) => at >= s.from && at < s.to);
    const open = result.at(-1);
    if (open && (span ? open.from === span.from : open.from === -1) && open.token.segs.at(-1)!.t !== " ") open.token.segs.push(seg);
    else result.push({ from: span ? span.from : -1, token: { segs: [seg], ...(span && ref(span, ctx)) } });
    at += seg.t.length;
  };
  for (const s of segs) {
    if (s.t === " ") { result.push({ from: -2, token: { segs: [s] } }); continue; }
    if (s.r !== undefined) {
      for (let k = at + 1; k < at + s.t.length; k++) if (cuts.has(k)) throw new Error(`Ruby group ${s.t} crosses a word boundary in ${ja}`);
      push(s); continue;
    }
    let part = "";
    for (const c of s.t) { if (part && cuts.has(at + part.length)) { push({ t: part }); part = ""; } part += c; }
    if (part) push({ t: part });
  }
  return result.map((r) => r.token);
}
function ref(u: WordUse, ctx: Ctx): Partial<Token> {
  if (u.word.kind === "course") return { word: u.word.id };
  if (u.word.kind === "note") return { note: { written: u.word.note.written, reading: u.word.note.reading, meaning: u.word.note.glosses.join(", ") + (CLEARER_NOTES[u.word.note.written] ? ` (${CLEARER_NOTES[u.word.note.written]})` : "") } };
  if (u.word.kind === "counted") return { note: { ...ctx.lex.counted.get(u.text)! } };
  if (u.word.kind === "name") return {};
  throw new Error(`${u.key} is on the N5 list but has no tap-note in content/source/notes.ts`);
}
function sentence(ruby: string, en: string, audio: string, ctx: Ctx, slow?: string): Sentence {
  const segs = parseRuby(ruby), ja = segsJa(segs);
  return { segs, tokens: tokens(segs, ja, ctx), ja, kana: segsKana(segs), en, origin: "ai", sourceRef: SOURCE_REF, audio, ...(slow && { slow }) };
}

/* ── Entries ── */
function findSense(refs: Refs, written: string, reading: string, glosses: string[]): { e: JmEntry; sense: number } {
  const hits = Object.values(refs.jmdict).filter((e) => writes(e, written) && readingsOf(e, written).some((r) => sameKana(r, reading)))
    .flatMap((e) => e.senses.map((s, i) => ({ e, sense: i + 1, ok: glosses.every((g) => hasGloss(s, g)) })).filter((h) => h.ok).slice(0, 1));
  if (hits.length !== 1) throw new Error(`${written} (${reading}) "${glosses.join(", ")}": ${hits.length} matching JMdict entries ${hits.map((h) => h.e.seq)}`);
  return hits[0]!;
}
/** Split a Sino-Japanese reading over its kanji. Kun readings are allowed only when on readings alone cannot do it. */
function splitOnyomi(written: string, reading: string, refs: Refs): { kanji: string; reading: string; kun?: boolean }[] | null {
  const chars = [...written];
  const walk = (i: number, rest: string, kunLeft: number): { kanji: string; reading: string; kun?: boolean }[] | null => {
    if (i === chars.length) return rest === "" ? [] : null;
    const k = refs.kanjidic[chars[i]!];
    if (!k) return null;
    const options = [...k.on.map((r) => ({ r, kun: false })), ...(kunLeft ? kunStems(k).map((r) => ({ r, kun: true })) : [])];
    // Unchanged readings first, so 夫 in 丈夫 is its own reading ブ and not a voiced フ.
    const sounds = options.flatMap((o) => soundsInWord(o.r, i === 0, i === chars.length - 1).map((s, n) => ({ ...o, s, n }))).sort((a, b) => Number(a.n > 0) - Number(b.n > 0));
    for (const { r, kun, s } of sounds) {
      if (!rest.startsWith(s)) continue;
      const tail = walk(i + 1, rest.slice(s.length), kun ? kunLeft - 1 : kunLeft);
      if (tail) return [{ kanji: chars[i]!, reading: r, ...(kun && { kun }) }, ...tail];
    }
    return null;
  };
  return walk(0, reading, 0) ?? walk(0, reading, 1);
}

function entry(w: WordRow, ctx: Ctx): Entry {
  const { refs, lex } = ctx;
  const segs = parseRuby(w.ruby), written = segsJa(segs), reading = segsKana(segs);
  const { e, sense } = findSense(refs, written, reading, w.glosses), s = e.senses[sense - 1]!;
  const jm = `JMdict ${e.seq}`, checks: Entry["checks"] = {};
  const also = ALSO_READ[w.id];
  const others = readingsOf(e, written).filter((r) => !sameKana(r, reading)), typedOnly = others.filter((r) => isRareReading(e, r));
  const readings = [reading, ...others.filter((r) => !typedOnly.includes(r)), ...(also ? [also.reading] : [])];
  checks.reading = { source: also ? `${jm}; ${also.reading}: JMdict ${also.seq}` : jm, passed: true };
  checks.meaning = { source: `${jm}, sense ${sense}`, passed: true };
  checks.pos = { source: `${jm}, sense ${sense}: ${s.pos.join("; ")}`, passed: true };
  const listed = lex.onN5(e), reason = exceptionReason(written);
  if (!listed && !reason) throw new Error(`${written} is not on the N5 list and has no exception`);
  checks.n5 = { source: listed ? `Open N5 list: ${listed}` : `Not on the open N5 list. ${reason}`, passed: true };
  const c = conjugate(written, s.pos);
  const entry: Entry = {
    id: w.id, written, readings, ...(typedOnly.length && { typedOnly }), segs, pos: posLabel(s.pos), origin: ({ w: "wago", k: "kango", l: "loan" } as const)[w.origin],
    meaning: w.glosses.join(", ") + (CLEARER[w.id] ? ` (${CLEARER[w.id]})` : ""), context: w.context, ...(c && { forms: { polite: c.polite, plain: written } }),
    example: sentence(w.example, w.en, `example/${w.id}`, ctx),
    audio: { word: wordVoices(w.id).map((v) => `word/${w.id}/${v}`), example: `example/${w.id}` },
    active: w.active, lesson: w.lesson, hasKanji: hasKanji(written), jmdict: { seq: e.seq, sense }, checks,
  };
  if (c) checks.forms = { source: `Conjugated from the JMdict verb class: ${s.pos[0]}`, passed: true };
  if (w.origin === "l") {
    const tags = [...new Map(e.senses.flatMap((x) => x.source).map((x) => [x.lang, x])).values()];
    entry.loanFrom = tags.length ? tags.map((t) => LANG[t.lang] ?? t.lang).join(" or ") : "English";
    checks.loan = { source: tags.length ? `${jm} language tag: ${tags.map((t) => `${t.lang}${t.text ? ` "${t.text}"` : ""}`).join(", ")}` : `${jm}: no language tag, which in JMdict means English`, passed: true };
  }
  if (w.origin === "k" && entry.hasKanji) {
    const split = splitOnyomi(written, reading, refs);
    if (!split) throw new Error(`${written} (${reading}): the reading does not split into KANJIDIC2 readings`);
    entry.onyomi = split.filter((x) => !x.kun).map(({ kanji, reading: r }) => ({ kanji, reading: r }));
    checks.onyomi = { source: `KANJIDIC2: ${split.map((x) => `${x.kanji} ${x.reading}${x.kun ? " (kun)" : ""}`).join(", ")}`, passed: true };
  }
  const zh = CHINESE[w.id];
  if (zh) {
    const { mandarin: pick, cantonese: usual, ...shown } = zh, all = mandarinReadings(refs.cedict, zh.simp, zh.trad), mandarin = pick ? [pick] : all;
    if (pick && !all.includes(pick)) throw new Error(`${w.id}: CC-CEDICT has no reading ${pick} for ${zh.trad}`);
    const skip = NO_CANTONESE[w.id];
    const cantonese = skip ? [] : usual ? [usual] : [[...zh.trad].map((ch) => { const r = refs.unihan[ch]?.[0]; if (!r) throw new Error(`Unihan has no Cantonese reading for ${ch}`); return r; }).join(" ")];
    entry.chinese = { ...shown, mandarin, cantonese };
    checks.chinese = { source: mandarin.length ? pick ? `CC-CEDICT: ${pick}, chosen by hand from ${all.length} readings of ${zh.trad}` : `CC-CEDICT: the reading of ${zh.trad}` : `CC-CEDICT has no entry for ${zh.trad}`, passed: true };
    checks.cantonese = { source: skip ?? (usual ? "Written by hand: the usual spoken reading" : "Unihan kCantonese, character by character"), passed: true };
  }
  checks.example = { source: "Grammar and word lists, checked by script with kuromoji", passed: true };
  if (sources.sayModel[w.id]) entry.say = sentence(sources.sayModel[w.id]!.ja, sources.sayModel[w.id]!.en, `say/${w.id}`, ctx);
  Object.assign(checks, reviewChecks(entry, ctx.reviews));
  return entry;
}

/* ── Dialogues ── */
function dialogue(d: DialogueSource, training: boolean, ctx: Ctx): Dialogue {
  return {
    id: d.id, lesson: d.lesson, title: d.title, setting: d.setting, register: d.register, speakers: d.speakers,
    lines: d.lines.map((l, i): Line => ({ ...sentence(l.ja, l.en, `line/${d.id}/${i}`, ctx, training ? `slow/${d.id}/${i}` : undefined), speaker: l.s })),
    questions: d.questions.map((q) => ({ q: q.q, options: [...q.options], answer: q.answer, why: q.why })),
    gaps: d.gaps.map((g, i): Gap => {
      const [before, after] = g.ja.split("＿") as [string, string];
      const opts = g.options.map((o) => parseRuby(o.trim()));
      const texts = opts.map(segsJa), readings = opts.map(segsKana);
      return {
        before: parseRuby(before + (g.gap.startsWith(" ") ? " " : "")), after: parseRuby(after),
        // Two options that look the same in kanji are only different in kana.
        options: new Set(texts).size === texts.length ? texts : readings, optionReadings: readings,
        answer: g.options.indexOf(g.gap), full: sentence(fillGap(g), g.en, `gap/${d.id}/${i}`, ctx), why: g.why,
      };
    }),
    ...(d.grammar && { grammar: { ...d.grammar, examples: d.grammar.examples.map((x, i) => sentence(x.ja, x.en, `gram/${d.id}/${i}`, ctx)) } }),
  };
}

export const contentHash = (course: Omit<Course, "contentVersion">) => {
  const { contentVersion: _, ...rest } = course as Course;
  return createHash("sha256").update(JSON.stringify(rest)).digest("hex").slice(0, 8);
};

export async function buildCourse(verdicts: ReviewFile | undefined = loadReviews()): Promise<Omit<Course, "contentVersion">> {
  const { refs, meta } = loadRefs();
  const rows = wordRows();
  const ctx: Ctx = { refs, reviews: verdicts, an: await analyser(), lex: makeLexicon(refs, rows.map((w) => ({ id: w.id, written: segsJa(parseRuby(w.ruby)) }))) };
  const pairs: Pair[] = pairRows().map((p) => {
    const side = (s: typeof p.a) => ({ kana: s.kana, written: s.written, meaning: s.meaning, accent: s.accent });
    return { id: p.id, contrast: p.contrast, a: side(p.a), b: side(p.b), samePitch: p.a.accent === p.b.accent };
  });
  const tests = sources.tests.map((d) => dialogue(d, false, ctx));
  return {
    entries: rows.map((w) => entry(w, ctx)), dialogues: sources.dialogues.map((d) => dialogue(d, true, ctx)),
    tests: { a: tests[0]!, b: tests[1]! }, pairs,
    credits: [
      { name: Object.values(VOICES).map((v) => `VOICEVOX:${v.name}`).join(", "), use: `The voices of the sound pairs are synthetic and were made with ${VOICE_ENGINE}. Anyone who uses the sounds elsewhere must follow the terms of each voice and give the same credit.`, licence: "Terms of VOICEVOX and of each voice library. Personal use is allowed with the credit. A company must ask the owner of 青山龍星 first", url: "https://voicevox.hiroshiba.jp/term/" },
      { name: "Kanji alive", use: `Recordings of ${said("Kanji alive")} words by native speakers, a woman and a man. Changed for this app: silence trimmed, loudness evened, saved as MP3. ${LIST}`, licence: "CC BY 4.0", url: "https://kanjialive.com/" },
      { name: "Tofugu and WaniKani", use: `Recordings of ${said("Tofugu and WaniKani")} words by a voice actor with a Tokyo accent. Changed for this app: silence trimmed, loudness evened, saved as MP3. The changed clips are shared under the same licence. ${LIST}`, licence: "CC BY-SA 4.0", url: "https://github.com/tofugu/japanese-vocabulary-pronunciation-audio" },
      { name: SPEECH_MODEL, use: "The voices of sentences, dialogues and of the words without a recording. Made on a computer with this open model by Aratako. They belong to no real person.", licence: "MIT", url: "https://github.com/Aratako/Irodori-TTS" },
      { name: "Fluent Emoji", use: "Pictures of the words and small pictures on the screens, made by Microsoft. The people, scenes and the journey were drawn for this app.", licence: "MIT", url: "https://github.com/microsoft/fluentui-emoji" },
      { name: "JMdict and KANJIDIC2", use: `Readings, meanings, parts of speech, loanword origins and kanji readings. Property of the Electronic Dictionary Research and Development Group, used in conformance with its licence. Excerpts ${meta.jmdict.version}. The Group now releases these files under version 4.0, and the dictionary data in this app is shared under 4.0 too.`, licence: meta.jmdict.licence, url: "https://www.edrdg.org/edrdg/licence.html" },
      { name: "CC-CEDICT", use: `Chinese words and Mandarin readings, converted to tone marks. ${meta.cedict.version}.`, licence: "CC BY-SA 4.0", url: "https://cc-cedict.org/" },
      { name: "Unihan Database", use: "Cantonese readings. Unicode 18.0.0.", licence: "Unicode License v3", url: "https://www.unicode.org/charts/unihan.html" },
      { name: "Open N5 word list", use: "Choice of words. From open-anki-jlpt-decks by Jamie Sinclair. Its page says that the words go back to decks from tanos.co.uk, the site of Jonathan Waller. It names no terms for them. Another project says they are Creative Commons BY, which could not be confirmed. JLPT publishes no official word list, so this one is an estimate.", licence: "MIT for the repository. The terms of the list behind it are not confirmed", url: "https://github.com/jamsinclair/open-anki-jlpt-decks" },
      { name: "Irodori: Japanese for Life in Japan", use: "Cited as the source for grammar points. No text or audio is copied.", licence: "© The Japan Foundation", url: "https://www.irodori.jpf.go.jp/en/" },
      { name: "ts-fsrs", use: "Review scheduling", licence: "MIT", url: "https://github.com/open-spaced-repetition/ts-fsrs" },
      { name: "Preact", use: "Interface", licence: "MIT", url: "https://preactjs.com/" },
      { name: "idb", use: "Storage on this device", licence: "ISC", url: "https://github.com/jakearchibald/idb" },
    ],
  };
}

/** Where each single recording is named, with its file name in the collection. */
const LIST = "The list of single files: https://github.com/Sai-C2/mimi/blob/main/content/source/recordings/index.json";
/** How many words have a recording from one collection. */
const said = (from: string) => Object.values(RECORDINGS).filter((r) => r.some((x) => SPEAKERS[x.by]!.from === from)).length;

export async function writeCourse(): Promise<void> {
  const course = await buildCourse(), hash = contentHash(course);
  const old = existsSync(out) ? (JSON.parse(readFileSync(out, "utf8")) as Course).contentVersion : "";
  // The date marks when the content last changed, so an unchanged rebuild gives the same file.
  const contentVersion = old.endsWith(`-${hash}`) ? old : `${new Date().toISOString().slice(0, 10)}-${hash}`;
  writeFileSync(out, `${JSON.stringify({ contentVersion, ...course })}\n`);
  console.log(`course.json ${contentVersion}: ${course.entries.length} words, ${course.dialogues.length} dialogues, 2 tests, ${course.pairs.length} pairs, ${Object.keys(NAMES).length} names`);
  const file = loadReviews(), waiting = sheetItems(course).filter((i) => ["missing", "stale"].includes(reviewState(i, file).state)).length;
  writeFileSync(new URL("sheet.md", reviews), printSheet(course));
  writeFileSync(new URL("pending.md", reviews), printPending(course, file));
  console.log(`Second-model review: ${waiting} items waiting, listed in content/reviews/pending.md`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await writeCourse();
