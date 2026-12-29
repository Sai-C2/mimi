/**
 * Independent verifier for public/course.json. It never calls the builder: it reads the finished course and
 * proves each item against the dictionary excerpts, the authored word lists and, when given, the audio files.
 * `npm run check:content` prints every error and exits 1 when there is one.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { CHINESE, CLEARER } from "../../content/source/words.ts";
import { CLEARER_NOTES, COMPOUNDS, COUNTERS, NUMERALS } from "../../content/source/notes.ts";
import { RECORDINGS, SPEAKERS } from "../../content/source/recordings.ts";
import { SPEECH_MODEL, SPEECH_VOICES } from "../../content/source/speech.ts";
import { VOICES } from "../../content/source/voices.ts";
import { optionOrder } from "../../src/lib/options.ts";
import type { AudioManifest, Contrast, Course, Dialogue, Entry, Sentence } from "../../src/types.ts";
import { analyser, type Analyser } from "./analyse.ts";
import { analyseSentence, type Analysis } from "./gate.ts";
import { GRAMMAR, type GrammarTag } from "./grammar.ts";
import { conjugate, hasGloss, isRareReading, kunStems, mandarinReadings, posLabel, readingsOf, sameKana, soundsInWord, writes } from "./jm.ts";
import { exceptionReason, makeLexicon, type Lexicon } from "./lexicon.ts";
import { normaliseReading, readingsMatch } from "./reading.ts";
import { loadRefs } from "./refs-load.ts";
import type { JmEntry, Refs } from "./refs-types.ts";
import { loadReviews, reviewChecks, reviewProblems, type ReviewFile } from "./review.ts";
import { hasKanji, pairRows } from "./source.ts";

export type CheckOptions = {
  analyse: Analyser;
  manifest?: AudioManifest; /** Reads a file of the site, null when missing. */ readFile?: (file: string) => Uint8Array | null;
  /** Fail when there is no manifest. */ requireAudio?: boolean;
  /** Verdicts of the second model. checkFiles always gives them, so a release cannot skip them. */ reviews?: ReviewFile;
};
export type CheckResult = { errors: string[]; notes: string[] };

const SOURCE_REF = "Written by Claude (Opus 5.6), 2026-12-26";
const KANA_ONLY = /^[ぁ-ゖァ-ヺー 、。？]+$/;
const DIALOGUE_IDS = ["d1", "d2", "d3", "d4", "d5", "d6", "d7"];
const CONTRASTS: Contrast[] = ["voicing", "long", "sokuon", "nasal", "ra-na"];
/** Voices by role. */
const ROLE = (use: string) => Object.keys(VOICES).filter((v) => VOICES[v]!.use === use);
const TRAINING = ROLE("training"), HELD = ROLE("held-out test voice"), SPEAKING = Object.keys(SPEECH_VOICES).filter((v) => SPEECH_VOICES[v]!.use === "training"), TEST_ONLY = Object.keys(SPEECH_VOICES).filter((v) => !SPEAKING.includes(v));

/** Beats: small kana attach to the kana before; っ, ん and ー count. */
export const moraCount = (kana: string) => kana.replace(/[^ぁ-ゖァ-ヺー]/g, "").replace(/[ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ]/g, "").length;

export function checkCourse(course: Course, refs: Refs, options: CheckOptions): CheckResult {
  const errors: string[] = [], notes: string[] = [];
  const lex = makeLexicon(refs, course.entries.map((e) => ({ id: e.id, written: e.written })));
  const byId = new Map(course.entries.map((e) => [e.id, e]));
  const audio = new Map<string, { kana: string; sentence?: Sentence; voices: string[] }>();
  const need = (id: string, kana: string, voices: string[], sentence?: Sentence) => {
    if (audio.has(id)) errors.push(`${id}: audio id used twice`);
    audio.set(id, { kana, voices, ...(sentence && { sentence }) });
  };

  /* ── Entries ── */
  if (course.entries.length !== 100) errors.push(`course: ${course.entries.length} words, needs exactly 100`);
  dupes(course.entries.map((e) => e.id)).forEach((id) => errors.push(`${id}: id used twice`));
  dupes(course.entries.map((e) => e.written)).forEach((w) => errors.push(`${w}: word listed twice`));
  for (const e of course.entries) {
    const at = `${e.id} ${e.written}`, err = (m: string) => errors.push(`${at}: ${m}`);
    if (!/^w\d{3}$/.test(e.id)) err("id must look like w001");
    checkEntry(e, refs, lex, err);
    checkSentence(e.example, e.lesson, `example/${e.id}`, `${at} example`, true);
    if (!e.example.tokens.some((t) => t.word === e.id)) err("the example does not contain the word");
    const people = RECORDINGS[e.id]?.map((r) => r.by), voices = people ?? ["s1", Number(e.id.slice(1)) % 2 ? "s3" : "s2"];
    if (people && (!people.length || new Set(people).size !== people.length || people.some((p) => !SPEAKERS[p]))) err("recordings must be of different known speakers");
    if (e.audio.word.join() !== voices.map((v) => `word/${e.id}/${v}`).join()) err("word audio must be its recordings, or two training voices, one of each kind");
    if (e.audio.example !== e.example.audio) err("example audio id differs");
    e.audio.word.forEach((id, i) => need(id, e.readings[0]!, [voices[i]!]));
    need(e.example.audio, e.example.kana, ["s1"], e.example);
    if (e.say) { checkSentence(e.say, e.lesson, `say/${e.id}`, `${at} say model`, true); need(e.say.audio, e.say.kana, ["s1"], e.say); }
    if (e.active && !e.context.trim()) err("a speaking card needs a situation");
  }

  /* ── Dialogues ── */
  if (course.dialogues.map((d) => d.id).join() !== DIALOGUE_IDS.join()) errors.push(`course: dialogues must be ${DIALOGUE_IDS.join(", ")} in order; test dialogues belong in course.tests only`);
  if (course.tests.a.id !== "ta" || course.tests.b.id !== "tb") errors.push("course: test dialogues must be ta and tb");
  for (const d of course.dialogues) {
    checkDialogue(d, 3);
    if (d.lines.length < 6 || d.lines.length > 8) errors.push(`${d.id}: ${d.lines.length} lines, needs 6 to 8`);
    if (d.gaps.length !== 5) errors.push(`${d.id}: ${d.gaps.length} gaps, needs 5`);
    checkGaps(d);
    const g = d.grammar;
    if (!g) errors.push(`${d.id}: no grammar note`);
    else {
      if (!/Irodori/.test(g.source) || !/\(p\. L\d+-\d+/.test(g.source)) errors.push(`${d.id}: the grammar note must name a page of a published source`);
      if (!/^https:\/\//.test(g.sourceUrl)) errors.push(`${d.id}: grammar source link`);
      g.examples.forEach((x, i) => { checkSentence(x, d.lesson, `gram/${d.id}/${i}`, `${d.id} grammar example ${i + 1}`, false); need(x.audio, x.kana, cast(d), x); });
    }
    const newWords = course.entries.filter((e) => e.lesson === d.lesson).length;
    if (!newWords) errors.push(`${d.id}: no words belong to lesson ${d.lesson}`);
  }
  balance("dialogue questions", course.dialogues.flatMap((d) => shown(d)));
  balance("gap answers", course.dialogues.flatMap((d) => d.gaps.map((g) => g.answer)));
  checkTests(course.tests.a, course.tests.b);
  // Nothing of the tests may appear in training material.
  const training = new Set([...course.entries.flatMap((e) => [e.example.ja, e.say?.ja]), ...course.dialogues.flatMap((d) => [...d.lines.map((l) => l.ja), ...d.gaps.map((g) => g.full.ja), ...(d.grammar?.examples.map((x) => x.ja) ?? [])])]);
  for (const t of [course.tests.a, course.tests.b]) for (const l of t.lines) if (training.has(l.ja)) errors.push(`${t.id}: a test line is also training material: ${l.ja}`);

  checkPairs();
  need("check/hello", "こんにちは", SPEAKING);
  checkAudio();
  if (!course.credits.length || course.credits.some((c) => !c.name || !c.licence || !/^https?:/.test(c.url))) errors.push("credits: every credit needs a name, a licence and a link");
  for (const must of ["VOICEVOX", ...Object.values(VOICES).map((v) => v.name), ...Object.values(SPEAKERS).map((s) => s.from), SPEECH_MODEL, "Fluent Emoji", "JMdict", "CC-CEDICT", "Unihan", "N5", "Irodori", "ts-fsrs", "Preact", "idb"]) if (!course.credits.some((c) => c.name.includes(must))) errors.push(`credits: ${must} is missing`);
  // One truth: the credit says what the excerpt says about its licence and its version.
  const { jmdict } = loadRefs().meta, dictionary = course.credits.find((c) => c.name.includes("JMdict"));
  if (dictionary && (dictionary.licence !== jmdict.licence || !dictionary.use.includes(jmdict.version))) errors.push("credits: JMdict does not name the licence and the version of its excerpt");
  const { contentVersion, ...rest } = course;
  if (contentVersion.slice(-8) !== createHash("sha256").update(JSON.stringify(rest)).digest("hex").slice(0, 8)) errors.push("course: contentVersion does not match the content. Run npm run content.");
  if (options.reviews) {
    errors.push(...reviewProblems(course, options.reviews));
    for (const e of course.entries) for (const [name, want] of Object.entries(reviewChecks(e, options.reviews)))
      if (e.checks[name]?.passed !== want.passed || e.checks[name]?.source !== want.source) errors.push(`${e.id} ${e.written}: check "${name}" does not say what the review record says. Run npm run content.`);
  }
  if (course.entries.some((e) => e.checks["Native speaker"]?.passed)) errors.push("course: no native speaker has checked anything yet, so no word may say so");
  notes.push("Native speaker review: not done");
  return { errors, notes };

  /* ───────── */
  function uses(s: Sentence): Analysis { return analyseSentence(options.analyse(s.ja), lex); }

  function checkSentence(s: Sentence, lesson: number, audioId: string, at: string, noteRequired: boolean) {
    const err = (m: string) => errors.push(`${at}: ${m}: ${s.ja}`);
    if (s.ja !== s.segs.map((x) => x.t).join("").replace(/ /g, "")) err("ja differs from its segments");
    if (s.kana !== s.segs.map((x) => x.r ?? x.t).join("").trim()) err("kana differs from its segments");
    if (!KANA_ONLY.test(s.kana)) err(`kana contains something that is not kana (${s.kana.replace(/[ぁ-ゖァ-ヺー 、。？]/g, "")})`);
    for (const x of s.segs) if (hasKanji(x.t) && !x.r) err(`no reading for ${x.t}`);
    if (s.tokens.flatMap((t) => t.segs).map((x) => `${x.t}|${x.r ?? ""}`).join("").replace(/\|/g, "") !== s.segs.map((x) => `${x.t}|${x.r ?? ""}`).join("").replace(/\|/g, "")) err("tokens do not cover the sentence");
    if (s.origin === "ai" && s.sourceRef !== SOURCE_REF) err("AI sentence without its source");
    if (!s.sourceRef) err("no source");
    if (!s.en.trim() || hasKanji(s.en)) err("no English");
    if (s.audio !== audioId) err(`audio id is ${s.audio}, expected ${audioId}`);

    const morphs = options.analyse(s.ja), a = analyseSentence(morphs, lex);
    a.problems.forEach((p) => err(`not taught or not listed: ${p}`));
    for (const t of a.tags) if (GRAMMAR[t].lesson > lesson) err(`${GRAMMAR[t].what} comes in lesson ${GRAMMAR[t].lesson}, this is lesson ${lesson}`);

    // Every word must be one of the 100 or carry a note.
    let pos = 0;
    const spans = s.tokens.map((t) => { const from = pos; pos += t.segs.map((x) => x.t).join("").replace(/ /g, "").length; return { t, from, to: pos }; });
    for (const w of a.words) {
      const mine = spans.filter((x) => x.to > w.from && x.from < w.to && x.t.segs[0]!.t !== " ");
      if (w.word.kind === "course") { const id = w.word.id; if (!mine.every((x) => x.t.word === id)) err(`${w.text} is not linked to ${id}`); }
      else if (w.word.kind === "name") continue;
      else if (noteRequired && !mine.every((x) => x.t.note || (w.key === "する" && x.t.word && x.from < w.from))) err(`${w.text} is outside the 100 words and has no tap-note`);
    }
    for (const t of s.tokens) { if (t.word && !byId.has(t.word)) err(`unknown word id ${t.word}`); if (t.note) checkNote(t.note, err); }

    // Furigana against the tokeniser's own dictionary. Numbers and listed compounds use their listed reading.
    let heard = "";
    for (let i = 0; i < morphs.length; i++) {
      const m = morphs[i]!, w = a.words.find((x) => x.from === m.at);
      const listed = w && (w.word.kind === "counted" ? lex.counted.get(w.text)!.reading : w.word.kind === "note" && (w.text in COMPOUNDS || morphs.some((x) => x.at > w.from && x.at < w.to)) ? w.word.note.reading : w.word.kind === "course" && /[Ａ-Ｚ]/.test(w.text) ? byId.get(w.word.id)!.readings[0] : undefined);
      if (listed) { heard += listed; while (morphs[i + 1] && morphs[i + 1]!.at < w!.to) i++; } else heard += m.sound ?? m.text;
    }
    if (normaliseReading(s.kana) !== normaliseReading(heard)) err(`furigana ${s.kana} but the tokeniser reads ${heard}`);
    if (normaliseReading(s.kana) !== normaliseReading("", s)) err("particle readings are ambiguous");
  }

  function checkNote(n: { written: string; reading: string; meaning: string }, err: (m: string) => void) {
    const counted = [...n.written], counter = COUNTERS[counted.at(-1)!];
    if (lex.counted.has(n.written)) {
      const digits = counted.slice(0, -1);
      let value = 0;
      for (const d of digits) { const v = NUMERALS[d]; if (!v) { err(`note ${n.written}: not a number`); return; } value = v >= 10 ? (value % 10 || 1) * v + (value - (value % 10)) : value + v; }
      const names: Record<number, string[]> = { 1: ["one"], 2: ["two", "second"], 3: ["three", "third"], 4: ["four"], 5: ["five", "fifth"], 6: ["six"], 7: ["seven"], 8: ["eight"], 9: ["nine"], 10: ["ten"], 11: ["eleven"], 12: ["twelve"], 30: ["thirty"], 3000: ["3,000"], 8000: ["8,000"] };
      if (!names[value]?.some((x) => n.meaning.startsWith(x))) err(`note ${n.written}: ${n.meaning} is not ${value}`);
      if (!counter || !refs.jmdict[counter.seq]?.senses.some((s) => hasGloss(s, counter.gloss))) err(`note ${n.written}: counter not in JMdict`);
      else if (!n.meaning.includes({ "o'clock": "o'clock", minute: "minute", yen: "yen", floor: "floor", "counter for books": "books", "counter for people": "people" }[counter.gloss] ?? counter.gloss)) err(`note ${n.written}: ${n.meaning} does not name the counter`);
      return;
    }
    const e = Object.values(refs.jmdict).find((x) => writes(x, n.written) && readingsOf(x, n.written).includes(n.reading) && x.senses.some((s) => glosses(plain(n.meaning, CLEARER_NOTES[n.written]), s)));
    if (!e) return err(`note ${n.written} (${n.reading}) "${n.meaning}" does not match one JMdict sense`);
    const parts = COMPOUNDS[n.written], listed = parts ? parts.every((p) => refs.n5.some((r) => r.written.split(/[;,] ?/).includes(p))) : lex.onN5(e) !== null;
    if (!listed && !exceptionReason(n.written)) err(`${n.written} is outside the 100 words and not on the N5 list`);
  }

  function cast(d: Dialogue) { return Object.values(d.speakers).map((s) => s.voice); }
  function checkDialogue(d: Dialogue, questions: number) {
    const training = DIALOGUE_IDS.includes(d.id), allowed = training ? SPEAKING : TEST_ONLY;
    for (const [k, s] of Object.entries(d.speakers)) if (!allowed.includes(s.voice)) errors.push(`${d.id}: speaker ${k} uses voice ${s.voice}, which is not ${training ? "a training" : "a test-dialogue"} voice`);
    if (new Set(cast(d)).size !== Object.keys(d.speakers).length) errors.push(`${d.id}: two speakers share a voice`);
    d.lines.forEach((l, i) => {
      checkSentence(l, d.lesson, `line/${d.id}/${i}`, `${d.id} line ${i + 1}`, true);
      const voice = d.speakers[l.speaker]?.voice;
      if (!voice) { errors.push(`${d.id} line ${i + 1}: unknown speaker ${l.speaker}`); return; }
      need(l.audio, l.kana, [voice], l);
      if (training) { if (l.slow !== `slow/${d.id}/${i}`) errors.push(`${d.id} line ${i + 1}: no slow audio`); else need(l.slow, l.kana, [voice], l); }
      else if (l.slow) errors.push(`${d.id} line ${i + 1}: test dialogues have no slow audio`);
    });
    if (d.questions.length !== questions) errors.push(`${d.id}: ${d.questions.length} questions, needs ${questions}`);
    d.questions.forEach((q, i) => {
      if (q.options.length !== 3 || new Set(q.options).size !== 3) errors.push(`${d.id} question ${i + 1}: needs three different options`);
      if (!q.options[q.answer]) errors.push(`${d.id} question ${i + 1}: no such answer`);
      // The reason quotes the line that settles it.
      const quotes = q.why.match(/[ぁ-ゖァ-ヺー 、]{3,}/g)?.map((x) => x.trim()).filter((x) => x.length > 2) ?? [];
      const said = d.lines.map((l) => normal(l.kana)).join("|");
      if (!quotes.length || !quotes.every((x) => said.includes(normal(x)))) errors.push(`${d.id} question ${i + 1}: the reason does not quote the dialogue: ${q.why}`);
    });
  }
  function checkGaps(d: Dialogue) {
    d.gaps.forEach((g, i) => {
      const at = `${d.id} gap ${i + 1}`;
      checkSentence(g.full, d.lesson, `gap/${d.id}/${i}`, at, false);
      need(g.full.audio, g.full.kana, cast(d), g.full);
      if (g.options.length !== 3 || new Set(g.options).size !== 3 || g.optionReadings.length !== 3 || new Set(g.optionReadings).size !== 3) errors.push(`${at}: needs three different options`);
      const kana = (r?: string) => normal([...g.before, r === undefined ? { t: "" } : { t: r }, ...g.after].map((s) => ("r" in s && s.r) || s.t).join(""));
      const right = g.optionReadings.map((r, k) => (kana(r) === normal(g.full.kana) ? k : -1)).filter((k) => k >= 0);
      if (right.length !== 1 || right[0] !== g.answer) errors.push(`${at}: exactly one option must complete the sentence, and it must be the answer`);
      if ([...g.before, ...g.after].some((s) => s.t.includes("＿"))) errors.push(`${at}: gap mark left in the text`);
    });
  }

  function checkTests(a: Dialogue, b: Dialogue) {
    checkDialogue(a, 10); checkDialogue(b, 10);
    for (const t of [a, b]) balance(`${t.id} questions`, shown(t));
    const stat = (d: Dialogue) => {
      const all = d.lines.map(uses), words = all.flatMap((x) => x.words).filter((w) => w.word.kind !== "name");
      const known = words.filter((w) => w.word.kind === "course").length;
      return { lines: d.lines.length, morae: d.lines.reduce((n, l) => n + moraCount(l.kana), 0), tags: new Set(all.flatMap((x) => [...x.tags])), known, words: words.length, share: known / words.length };
    };
    const x = stat(a), y = stat(b);
    const taught = (s: Set<GrammarTag>) => [...s].filter((t) => GRAMMAR[t].lesson > 0).sort();
    if (x.lines !== y.lines) errors.push(`tests: ${x.lines} and ${y.lines} lines`);
    if (Math.abs(x.morae - y.morae) / Math.max(x.morae, y.morae) > 0.1) errors.push(`tests: ${x.morae} and ${y.morae} morae differ by more than 10%`);
    if (taught(x.tags).join() !== taught(y.tags).join()) errors.push(`tests: grammar differs. Only A: ${taught(x.tags).filter((t) => !y.tags.has(t))}. Only B: ${taught(y.tags).filter((t) => !x.tags.has(t))}`);
    if (Math.abs(x.share - y.share) > 0.05) errors.push(`tests: ${pct(x.share)} and ${pct(y.share)} of the words are from the 100, more than 5 points apart`);
    const line = b.lines.findIndex((l) => l.ja.includes("予約をお願いします"));
    if (line < 0) errors.push("tb: must contain 予約をお願いします");
    if (!b.questions.some((q) => normal(q.why).includes("よやくをおねがいします"))) errors.push("tb: a question must depend on 予約をお願いします");
    notes.push(`Tests A and B: ${x.lines}/${y.lines} lines, ${x.morae}/${y.morae} morae, ${x.known} of ${x.words} (${pct(x.share)}) and ${y.known} of ${y.words} (${pct(y.share)}) words from the 100, taught grammar: ${taught(x.tags).join(", ")}`);
    const only = (p: Set<GrammarTag>, q: Set<GrammarTag>) => [...p].filter((t) => GRAMMAR[t].lesson === 0 && !q.has(t));
    notes.push(`Tests, assumed grammar found in one only: A ${only(x.tags, y.tags).join(", ") || "none"}; B ${only(y.tags, x.tags).join(", ") || "none"}`);
  }

  function checkPairs() {
    const rows = new Map(pairRows().map((p) => [p.id, p]));
    dupes(course.pairs.map((p) => p.id)).forEach((id) => errors.push(`${id}: pair id used twice`));
    dupes(course.pairs.map((p) => [p.a.kana, p.b.kana].sort().join("/"))).forEach((k) => errors.push(`${k}: pair used twice`));
    for (const c of CONTRASTS) {
      const mine = course.pairs.filter((p) => p.contrast === c);
      if (mine.length !== 8) errors.push(`pairs: ${mine.length} for ${c}, needs 8`);
      mine.forEach((p, i) => { if (p.id !== `${c}-${i + 1}`) errors.push(`${p.id}: pair ids must run ${c}-1 to ${c}-8 in order`); });
    }
    for (const p of course.pairs) {
      for (const side of ["a", "b"] as const) {
        const w = p[side], row = rows.get(p.id)?.[side], at = `${p.id} ${w.kana}`;
        if (!KANA_ONLY.test(w.kana)) errors.push(`${at}: not kana`);
        if (!Number.isInteger(w.accent) || w.accent < 0 || w.accent > moraCount(w.kana)) errors.push(`${at}: impossible pitch ${w.accent}`);
        for (const v of [...TRAINING, ...HELD]) need(`pair/${p.id}/${side}/${v}`, w.kana, [v]);
        const direct = Object.values(refs.jmdict).some((e) => writes(e, w.written) && readingsOf(e, w.written).some((r) => sameKana(r, w.kana)) && e.senses.some((s) => glosses(w.meaning, s)));
        if (direct) continue;
        // Not a headword: it must be a stated inflection of one.
        const verb = row?.form && Object.values(refs.jmdict).find((e) => writes(e, row.base) && e.senses.some((s) => glosses(row.baseMeaning, s)) && readingsOf(e, row.base).some((r) => e.senses.some((s) => conjugate(r, s.pos)?.[row.form!] === w.kana)));
        if (!verb) errors.push(`${at} (${w.written}, "${w.meaning}"): not a JMdict word with that meaning, nor a stated inflection of one`);
      }
      if (!onlyDiffersBy(p.contrast, p.a.kana, p.b.kana)) errors.push(`${p.id}: ${p.a.kana} and ${p.b.kana} differ by more than the ${p.contrast} contrast`);
      if (p.samePitch !== (p.a.accent === p.b.accent)) errors.push(`${p.id}: samePitch is wrong`);
    }
    const off = course.pairs.filter((p) => !p.samePitch);
    notes.push(`Pairs: ${course.pairs.length - off.length} of ${course.pairs.length} have the same pitch pattern${off.length ? `. Not the same: ${off.map((p) => `${p.a.kana}/${p.b.kana}`).join(", ")}` : ""}`);
  }

  function checkAudio() {
    const { manifest, readFile } = options;
    if (!manifest) { (options.requireAudio ? errors : notes).push(`Audio: no manifest, ${audio.size} sounds are needed`); return; }
    for (const [id, want] of audio) {
      const got = manifest.items[id];
      if (!got) { errors.push(`audio ${id}: missing`); continue; }
      if (!want.voices.includes(got.voice)) errors.push(`audio ${id}: voice ${got.voice}, expected ${want.voices.join(" or ")}`);
      if (!(got.voice in SPEECH_VOICES) && !readingsMatch(want.kana, got.reading, want.sentence)) errors.push(`audio ${id}: the engine reads ${got.reading}, the course says ${want.kana}`);
      if (!(got.ms > 100)) errors.push(`audio ${id}: ${got.ms} ms is too short`);
      const bytes = readFile?.(got.file);
      if (!readFile) continue;
      if (!bytes) { errors.push(`audio ${id}: file ${got.file} is missing`); continue; }
      if (bytes.byteLength !== got.bytes) errors.push(`audio ${id}: file is ${bytes.byteLength} bytes, manifest says ${got.bytes}`);
      if (createHash("sha256").update(bytes).digest("hex") !== got.sha256) errors.push(`audio ${id}: file hash differs`);
    }
    for (const id of Object.keys(manifest.items)) if (!audio.has(id)) errors.push(`audio ${id}: not used by the course`);
    notes.push(`Audio: ${audio.size} sounds needed, ${Object.keys(manifest.items).length} in the manifest (${manifest.engine})`);
  }

  /** Where the right answers stand on the screen, after the options are mixed. */
  function shown(d: Dialogue): number[] { return d.questions.map((q, i) => optionOrder(`${d.id}/${i}`, q.options.length).indexOf(q.answer)); }
  function balance(what: string, answers: number[]) {
    const n = [0, 1, 2].map((k) => answers.filter((a) => a === k).length);
    if (Math.max(...n) - Math.min(...n) > Math.max(1, Math.round(answers.length * 0.1))) errors.push(`${what}: right answers sit at positions ${n.join("/")}, not balanced`);
    notes.push(`${what}: right answers at positions ${n.join("/")}`);
  }
}

function checkEntry(e: Entry, refs: Refs, lex: Lexicon, err: (m: string) => void) {
  const jm: JmEntry | undefined = refs.jmdict[e.jmdict.seq], sense = jm?.senses[e.jmdict.sense - 1];
  if (!jm || !sense) return err(`JMdict ${e.jmdict.seq} sense ${e.jmdict.sense} is not in the reference data`);
  if (!writes(jm, e.written)) err(`JMdict ${jm.seq} is not written ${e.written}`);
  if (e.written !== e.segs.map((s) => s.t).join("") || e.readings[0] !== e.segs.map((s) => s.r ?? s.t).join("")) err("ruby does not match the word");
  for (const r of e.readings) {
    if (!/^[ぁ-ゖァ-ヺー]+$/.test(r)) err(`reading ${r} is not kana`);
    const ok = readingsOf(jm, e.written).some((x) => sameKana(x, r)) || (hasKanji(e.written) && r !== e.readings[0] && Object.values(refs.jmdict).some((x) => x.kanji.some((k) => k.text === e.written) && readingsOf(x, e.written).includes(r) && e.checks.reading?.source.includes(String(x.seq))));
    if (!ok) err(`JMdict does not give ${r} as a reading of ${e.written}`);
    else if (r !== e.readings[0] && isRareReading(jm, r)) err(`${r} is rare in JMdict. It belongs in typedOnly, where it is never shown`);
  }
  for (const r of e.typedOnly ?? []) if (e.readings.includes(r) || !readingsOf(jm, e.written).includes(r)) err(`typed-only reading ${r} is not another JMdict reading of ${e.written}`);
  if (!glosses(plain(e.meaning, CLEARER[e.id]), sense)) err(`"${e.meaning}" is not made of glosses from JMdict ${jm.seq} sense ${e.jmdict.sense} (${sense.gloss.join(", ")})`);
  if (e.pos !== posLabel(sense.pos) || !e.pos || e.pos.includes("?")) err(`part of speech "${e.pos}", JMdict says ${sense.pos.join("; ")}`);
  if (e.hasKanji !== hasKanji(e.written)) err("hasKanji is wrong");
  if (!lex.onN5(jm) && !exceptionReason(e.written)) err("not on the open N5 list and no exception is written down");

  const verb = conjugate(e.written, sense.pos);
  if (verb && (e.forms?.plain !== e.written || e.forms.polite !== verb.polite)) err(`verb forms should be ${verb.polite} and ${e.written}`);
  if (!verb && e.forms) err("only verbs have forms");

  /* origin */
  const tags = [...new Set(jm.senses.flatMap((s) => s.source).map((s) => s.lang))];
  const LANGUAGE: Record<string, string> = { eng: "English", fre: "French", ger: "German", dut: "Dutch", por: "Portuguese", ita: "Italian", spa: "Spanish", rus: "Russian" };
  if (e.origin === "loan") {
    const want = tags.length ? tags.map((t) => LANGUAGE[t] ?? t).join(" or ") : "English";
    if (e.loanFrom !== want) err(`loanword from ${e.loanFrom}, JMdict says ${want}`);
  } else if (e.loanFrom) err("only loanwords have a source language");
  else if (tags.length) err(`JMdict marks this as a loanword from ${tags.join(", ")}`);
  const kanji = [...e.written];
  if (e.origin === "kango" && e.hasKanji) {
    if (!e.onyomi?.length) err("no on'yomi given");
    for (const o of e.onyomi ?? []) if (!refs.kanjidic[o.kanji]?.on.includes(o.reading)) err(`KANJIDIC2 has no on'yomi ${o.reading} for ${o.kanji} (it has ${refs.kanjidic[o.kanji]?.on.join(", ") ?? "no entry"})`);
    const native = kanji.filter((k) => kanji.filter((x) => x === k).length > (e.onyomi ?? []).filter((o) => o.kanji === k).length);
    if (!spells(kanji, e.readings[0]!, (k) => [...(e.onyomi ?? []).filter((o) => o.kanji === k).map((o) => o.reading), ...(native.includes(k) ? kunStems(refs.kanjidic[k] ?? { on: [], kun: [] }) : [])])) err(`${e.readings[0]} is not the sum of its kanji readings`);
    if (kanji.length - (e.onyomi?.length ?? 0) > 1) err("more than one kanji has no on'yomi");
  } else if (e.onyomi) err("on'yomi are only for Sino-Japanese words");
  if (e.origin === "wago" && kanji.length > 1 && kanji.every(hasKanji) && spells(kanji, e.readings[0]!, (k) => refs.kanjidic[k]?.on ?? [])) {
    // 名前 and 仕事 style words can be spelt out by on readings only if every kanji agrees.
    err("marked native, but its reading is all on'yomi");
  }

  /* Chinese */
  const zh = e.chinese;
  if (zh) {
    const all = mandarinReadings(refs.cedict, zh.simp, zh.trad);
    if (!refs.cedictAsked.includes(zh.simp) || !refs.cedictAsked.includes(zh.trad)) err(`${zh.trad} was never looked up in CC-CEDICT. Run npm run refs.`);
    // One reading is shown. Where the character has several, the one that fits the word is chosen by hand.
    if (zh.mandarin.length !== Math.min(1, all.length) || zh.mandarin.some((m) => !all.includes(m))) err(`Mandarin ${zh.mandarin.join(", ") || "none"}, CC-CEDICT gives ${all.length} reading(s): ${all.join(", ") || "none"}`);
    if (!all.length && !/^Not an? .*Chinese/.test(zh.note)) err(`${zh.trad} is not in CC-CEDICT and the note does not say so`);
    if (/^Not a word in modern Chinese/.test(zh.note) && zh.mandarin.length + zh.cantonese.length) err("the note says it is not a Chinese word, but a Chinese reading is shown");
    if (zh.cantonese.length === 0) { if (!/Unihan/.test(e.checks.cantonese?.source ?? "")) err("no Cantonese reading and no reason"); }
    else if (CHINESE[e.id]?.cantonese) { if (zh.cantonese.join() !== CHINESE[e.id]!.cantonese || !/by hand/.test(e.checks.cantonese?.source ?? "")) err("the Cantonese reading differs from the one written by hand"); }
    else {
      const parts = zh.cantonese.map((c) => c.split(" "));
      if (parts.some((p) => p.length !== [...zh.trad].length || p.some((r, i) => !refs.unihan[[...zh.trad][i]!]?.includes(r)))) err(`Cantonese ${zh.cantonese.join(", ")} is not Unihan's`);
    }
    if (!["same", "partial", "false-friend"].includes(zh.relation) || !zh.note.trim()) err("the Chinese comparison needs a relation and a note");
  }

  const required = ["reading", "meaning", "pos", "n5", "example", ...(verb ? ["forms"] : []), ...(e.origin === "loan" ? ["loan"] : []), ...(e.onyomi ? ["onyomi"] : []), ...(zh ? ["chinese", "cantonese"] : [])];
  for (const k of required) if (!e.checks[k]?.source || !e.checks[k]!.passed) err(`check "${k}" is missing or failed`);
  if (!e.checks.reading?.source.includes(`JMdict ${jm.seq}`) || !e.checks.meaning?.source.includes(`JMdict ${jm.seq}, sense ${e.jmdict.sense}`)) err("reading and meaning must name their JMdict entry and sense");
}

/** The meaning without the bracket that the course itself adds. */
const plain = (meaning: string, added: string | undefined) => (added && meaning.endsWith(` (${added})`) ? meaning.slice(0, -added.length - 3) : meaning);
/** Every comma-separated part of `meaning` is a gloss of this one sense. */
const glosses = (meaning: string, s: JmEntry["senses"][number]) => hasGloss(s, meaning) || meaning.split(", ").every((g) => hasGloss(s, g));
const spells = (kanji: string[], reading: string, options: (k: string) => string[]): boolean => {
  const go = (i: number, rest: string): boolean => i === kanji.length ? rest === "" : options(kanji[i]!).some((r) => soundsInWord(r, i === 0, i === kanji.length - 1).some((s) => s && rest.startsWith(s) && go(i + 1, rest.slice(s.length))));
  return go(0, reading);
};
const normal = (kana: string) => kana.replace(/[ 、。？]/g, "");
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const dupes = (xs: string[]) => [...new Set(xs.filter((x, i) => xs.indexOf(x) !== i))];

/** Are the two words the same once this one contrast is taken away? */
export function onlyDiffersBy(contrast: Contrast, a: string, b: string): boolean {
  const kata = (s: string) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  const [x, y] = [kata(a), kata(b)];
  if (x === y) return false;
  const places = (f: (c: string) => string) => x.length === y.length && [...x].filter((c, i) => c !== y[i]).length === 1 && f(x) === f(y);
  switch (contrast) {
    case "voicing": return places((s) => s.normalize("NFD").replace(/[\u3099\u309a]/g, ""));
    case "ra-na": return places((s) => s.replace(/[ナニヌネノ]/g, (c) => "ラリルレロ"["ナニヌネノ".indexOf(c)]!));
    case "sokuon": return x.replace(/ッ/g, "") === y.replace(/ッ/g, "");
    case "long": return normaliseReading(x).replace(/ー/g, "") === normaliseReading(y).replace(/ー/g, "") && normaliseReading(x) !== normaliseReading(y);
    case "nasal": {
      if (x.replace(/ン/g, "") === y.replace(/ン/g, "")) return true;
      // きねん / きんえん and あに / あんい: the same letters, with ん closing a beat or な行 opening one.
      const letters = (s: string) => s.replace(/[ナニヌネノ]/g, (c) => `ン${"アイウエオ"["ナニヌネノ".indexOf(c)]}`);
      return letters(x) === letters(y);
    }
  }
}

export async function checkFiles(options: { requireAudio?: boolean } = {}): Promise<CheckResult> {
  const site = new URL("../../public/", import.meta.url);
  const file = new URL("course.json", site), list = new URL("audio-manifest.json", site);
  if (!existsSync(file)) return { errors: ["public/course.json is missing. Run npm run content."], notes: [] };
  const course = JSON.parse(readFileSync(file, "utf8")) as Course;
  const reviews = loadReviews();
  if (!reviews) return { errors: ["content/reviews/second-model.json is missing. The course has no second-model review."], notes: [] };
  const manifest = existsSync(list) ? (JSON.parse(readFileSync(list, "utf8")) as AudioManifest) : undefined;
  return checkCourse(course, loadRefs().refs, {
    analyse: await analyser(), reviews, ...options, ...(manifest && { manifest }),
    readFile: (f) => { const u = new URL(f, site); return u.href.startsWith(site.href) && existsSync(u) ? readFileSync(u) : null; },
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Audio is required for a release. `--no-audio-yet` is for working on the text before the voices are made.
  const { errors, notes } = await checkFiles({ requireAudio: !process.argv.includes("--no-audio-yet") });
  notes.forEach((n) => console.log(`  ${n}`));
  if (errors.length) { console.error(`\nContent check failed, ${errors.length} error(s):`); errors.forEach((e) => console.error(`  ✗ ${e}`)); process.exit(1); }
  console.log("\nContent check passed.");
}
