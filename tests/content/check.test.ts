/** Plants one error at a time in the real course and proves the content check reports it. */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { RECORDINGS, recordingFile, SPEAKERS } from "../../content/source/recordings.ts";
import { SPEECH_VOICES } from "../../content/source/speech.ts";
import { VOICES } from "../../content/source/voices.ts";
import type { AudioManifest, Course, Sentence } from "../../src/types.ts";
import { analyser, type Analyser } from "../../tools/content/analyse.ts";
import { buildCourse, contentHash } from "../../tools/content/build.ts";
import { checkCourse, onlyDiffersBy, type CheckOptions } from "../../tools/content/check.ts";
import { loadRefs } from "../../tools/content/refs-load.ts";
import { allAudioItems } from "../../tools/content/sentences.ts";

const { refs } = loadRefs();
let analyse: Analyser, good: Course;
beforeAll(async () => {
  analyse = await analyser();
  const c = await buildCourse();
  good = { contentVersion: `test-${contentHash(c)}`, ...c };
}, 60_000);

/** Change a copy, keep the hash honest, and return the errors. */
function plant(change: (c: Course) => void, options: Partial<CheckOptions> = {}): string[] {
  const c = structuredClone(good);
  change(c);
  c.contentVersion = `test-${contentHash(c)}`;
  return checkCourse(c, refs, { analyse, ...options }).errors;
}
const word = (c: Course, written: string) => c.entries.find((e) => e.written === written)!;
/** Swap plain text inside a sentence consistently, so only the content itself is wrong. */
function rewrite(s: Sentence, segs: Sentence["segs"]) {
  s.segs = segs; s.tokens = [{ segs }];
  s.ja = segs.map((x) => x.t).join("").replace(/ /g, ""); s.kana = segs.map((x) => x.r ?? x.t).join("");
}

describe("the finished course", () => {
  it("passes", () => expect(plant(() => {})).toEqual([]));
  it("has 100 words, 7 dialogues, 2 separate tests and 40 pairs", () => {
    expect(good.entries).toHaveLength(100);
    expect(good.dialogues.map((d) => d.id)).toEqual(["d1", "d2", "d3", "d4", "d5", "d6", "d7"]);
    expect([good.tests.a.id, good.tests.b.id]).toEqual(["ta", "tb"]);
    expect(good.pairs).toHaveLength(40);
  });
});

describe("planted dictionary errors", () => {
  it("易 with the on'yomi やく", () => {
    const errors = plant((c) => {
      const e = word(c, "予約");
      e.onyomi = [{ kanji: "易", reading: "ヤク" }];
    });
    expect(errors.join("\n")).toContain("KANJIDIC2 has no on'yomi ヤク for 易 (it has エキ, イ)");
  });
  it("便宜 with a reading it does not have, or with two at once", () => {
    const zh = (mandarin: string[]) => (c: Course) => {
      word(c, "安い").chinese = { simp: "便宜", trad: "便宜", mandarin, cantonese: ["bin6 ji4"], relation: "partial", note: "Two words in one spelling." };
    };
    expect(plant(zh(["pián yí"])).join("\n")).toMatch(/安い.*CC-CEDICT gives 2 reading\(s\): biàn yí, pián yi/);
    expect(plant(zh(["pián yi", "biàn yí"])).join("\n")).toMatch(/安い.*CC-CEDICT gives 2/);
    expect(plant(zh(["pián yi"]))).toEqual([]);
  });
  it("心中 is read しんじゅう and しんちゅう in different JMdict entries", () => {
    const kana = Object.values(refs.jmdict).filter((e) => e.kanji.some((k) => k.text === "心中")).map((e) => e.kana[0]!.text).sort();
    expect(kana).toEqual(["しんじゅう", "しんちゅう"]);
  });
  it("a gloss that JMdict does not have", () => expect(plant((c) => { word(c, "海").meaning = "lake"; }).join("\n")).toContain('"lake" is not made of glosses'));
  it("glosses taken from two different senses", () => expect(plant((c) => { word(c, "高い").meaning = "high, expensive"; }).join("\n")).toContain("not made of glosses"));
  it("a wrong reading", () => expect(plant((c) => { word(c, "海").readings.push("かい"); }).join("\n")).toContain("JMdict does not give かい"));
  it("a rare reading that the app would show", () => {
    expect(good.entries.filter((e) => e.typedOnly).map((e) => `${e.written} ${e.typedOnly}`)).toEqual(["軽い かろい", "毎朝 まいちょう", "難しい むつかしい", "大丈夫 だいじょぶ"]);
    expect(plant((c) => { word(c, "毎朝").readings.push("まいちょう"); }).join("\n")).toContain("まいちょう is rare in JMdict");
    expect(plant((c) => { word(c, "毎朝").typedOnly = ["まいばん"]; }).join("\n")).toContain("typed-only reading まいばん");
  });
  it("a wrong part of speech", () => expect(plant((c) => { word(c, "帰る").pos = "る-verb"; }).join("\n")).toContain("part of speech"));
  it("帰る conjugated as a る-verb", () => expect(plant((c) => { word(c, "帰る").forms!.polite = "帰ます"; }).join("\n")).toContain("帰ります"));
  it("a wrong loanword origin", () => expect(plant((c) => { word(c, "レストラン").loanFrom = "English"; }).join("\n")).toContain("JMdict says French"));
  it("a wrong Cantonese reading", () => expect(plant((c) => { word(c, "山").chinese!.cantonese = ["saan3"]; }).join("\n")).toContain("not Unihan's"));
  it("a check that was never made", () => expect(plant((c) => { delete word(c, "山").checks.reading; }).join("\n")).toContain('check "reading" is missing'));
  it("99 words, or one id twice", () => {
    expect(plant((c) => { c.entries.pop(); }).join("\n")).toContain("needs exactly 100");
    expect(plant((c) => { c.entries[5]!.id = "w001"; }).join("\n")).toContain("id used twice");
  });
});

describe("planted sentence errors", () => {
  const line = (segs: Sentence["segs"], at = 1, d = 0) => plant((c) => rewrite(c.dialogues[d]!.lines[at]!, segs)).join("\n");
  it("たい in a pilot dialogue", () => {
    const errors = plant((c) => {
      const l = c.dialogues[0]!.lines[1]!;
      l.segs.at(-1)!.t = "きたいです。"; l.tokens.at(-1)!.segs = [{ t: "。" }]; l.tokens.at(-2)!.segs.at(-1)!.t = "きたいです";
      l.ja = l.ja.replace("行きます", "行きたいです"); l.kana = l.kana.replace("いきます", "いきたいです");
    });
    expect(errors.join("\n")).toContain("auxiliary たい");
    expect(errors.find((e) => e.includes("たい"))).toMatch(/^d1 line 2/);
  });
  it.each([
    ["ましょう", [{ t: "行", r: "い" }, { t: "きましょう。" }], "ましょ is not taught"],
    ["the potential", [{ t: "泳", r: "およ" }, { t: "げますか。" }], "泳げる"],
    ["the られる potential", [{ t: "食", r: "た" }, { t: "べられます。" }], "verb ending られる"],
    ["ば", [{ t: "駅", r: "えき" }, { t: "へ " }, { t: "行", r: "い" }, { t: "けば " }, { t: "分", r: "わ" }, { t: "かります。" }], "conjunction ば"],
    ["から as because", [{ t: "雪", r: "ゆき" }, { t: "だから、" }, { t: "行", r: "い" }, { t: "きません。" }], "だ"],
    ["a clause before a noun", [{ t: "昨日", r: "きのう" }, { t: " " }, { t: "買", r: "か" }, { t: "った " }, { t: "本", r: "ほん" }, { t: "です。" }], "past form before 本"],
    ["大きいの家", [{ t: "大", r: "おお" }, { t: "きいの " }, { t: "家", r: "いえ" }, { t: "です。" }], "大きいの"],
    ["でした", [{ t: "日曜日", r: "にちようび" }, { t: "でした。" }], "でし is not taught"],
    ["a word outside both lists", [{ t: "弁護士", r: "べんごし" }, { t: "が います。" }], "word not listed: 弁護士"],
  ] as [string, Sentence["segs"], string][])("%s", (_, segs, message) => expect(line(segs, 1, 6)).toContain(message));
  it("grammar from a later lesson", () => expect(line([{ t: "ちょっと " }, { t: "待", r: "ま" }, { t: "って " }, { t: "ください。" }], 1, 1)).toContain("てください comes in lesson 5, this is lesson 2"));
  it("an N5 word without its tap-note", () => expect(plant((c) => { for (const t of c.dialogues[1]!.lines[2]!.tokens) delete t.note; }).join("\n")).toContain("どこ is outside the 100 words and has no tap-note"));
  it("a kanji left in the kana", () => expect(plant((c) => { const l = c.dialogues[0]!.lines[1]!; l.kana = l.kana.replace("うみ", "海"); }).join("\n")).toContain("not kana (海)"));
  it("a kanji without a reading", () => expect(plant((c) => { const l = c.dialogues[0]!.lines[1]!; const s = l.segs.find((x) => x.t === "海")!; delete s.r; l.kana = l.kana.replace("うみ", "海"); }).join("\n")).toContain("no reading for 海"));
  it("wrong furigana", () => expect(plant((c) => { const l = c.dialogues[0]!.lines[1]!; for (const s of [...l.segs, ...l.tokens.flatMap((t) => t.segs)]) if (s.t === "海") s.r = "かい"; l.kana = l.kana.replace("うみ", "かい"); }).join("\n")).toContain("the tokeniser reads"));
});

describe("planted dialogue, test and pair errors", () => {
  it("a test dialogue among the training dialogues", () => expect(plant((c) => { c.dialogues.push(c.tests.a); }).join("\n")).toContain("belong in course.tests only"));
  it("a gap with two right options", () => expect(plant((c) => { const g = c.dialogues[0]!.gaps[0]!; g.optionReadings[1] = g.optionReadings[0]!; }).join("\n")).toContain("exactly one option"));
  it("a gap whose answer points at a wrong option", () => expect(plant((c) => { const g = c.dialogues[0]!.gaps[0]!; g.answer = (g.answer + 1) % 3; }).join("\n")).toContain("exactly one option"));
  it("answers that always sit first", () => expect(plant((c) => { for (const d of c.dialogues) for (const q of d.questions) q.answer = 0; }).join("\n")).toContain("not balanced"));
  it("a reason that is not in the dialogue", () => expect(plant((c) => { c.tests.a.questions[0]!.why = "かぎを わすれました。"; }).join("\n")).toContain("does not quote the dialogue"));
  it("tests of different length", () => expect(plant((c) => { c.tests.b.lines.pop(); }).join("\n")).toContain("10 and 9 lines"));
  it("test B without 予約をお願いします", () => expect(plant((c) => { c.tests.b.lines[1] = structuredClone(c.tests.b.lines[4]!); }).join("\n")).toContain("must contain 予約をお願いします"));
  it("書ぐ, which does not exist, as a pair word", () => expect(plant((c) => { const p = c.pairs[0]!; p.a = { kana: "かく", written: "書く", meaning: "to write", accent: 1 }; p.b = { kana: "かぐ", written: "書ぐ", meaning: "to write", accent: 1 }; }).join("\n")).toContain("not a JMdict word"));
  it("a pair that differs in two sounds", () => {
    expect(plant((c) => { c.pairs[0]!.a = { kana: "てんし", written: "天使", meaning: "angel", accent: 1 }; }).join("\n")).toContain("differ by more than the voicing contrast");
    expect(onlyDiffersBy("sokuon", "きて", "きって")).toBe(true);
    expect(onlyDiffersBy("long", "ビル", "ビール")).toBe(true);
    expect(onlyDiffersBy("nasal", "きねん", "きんえん")).toBe(true);
    expect(onlyDiffersBy("nasal", "きねん", "きえん")).toBe(false);
    expect(onlyDiffersBy("ra-na", "はら", "ばな")).toBe(false);
  });
});

describe("audio", () => {
  const bytes = new Uint8Array([1, 2, 3]), sha256 = createHash("sha256").update(bytes).digest("hex");
  const toEngine = (kana: string) => kana.replace(/[ 、。？]/g, "").replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  /** An invented manifest for these tests only: every stored reading, spoken back. */
  const manifest = (): AudioManifest => ({
    engine: "test", items: Object.fromEntries(allAudioItems().map((a) => [a.id, { file: "a/x.mp3", ms: 500, bytes: 3, sha256, voice: a.voiceKey, reading: spoken(a.kana) }])),
  });
  const spoken = (kana: string) => toEngine(kana === "こんにちは" ? "こんにちわ" : kana.split(/(?<=[ 、。？])/).map((p) => p.replace(/^(?!はは[ 、。？]?$)(.+)は([ 、。？]*)$/, "$1わ$2").replace(/^(.+)へ([ 、。？]*)$/, "$1え$2")).join(""));
  const check = (change: (m: AudioManifest) => void) => { const m = manifest(); change(m); return plant(() => {}, { manifest: m, readFile: (f) => (f === "a/x.mp3" ? bytes : null) }).join("\n"); };

  it("a complete set passes, with particles said わ, え and お", () => expect(check(() => {})).toBe(""));
  it("えいが read as エエガ passes", () => expect(check((m) => { m.items["word/w011/kw"]!.reading = "エ'エガ"; m.items["example/w011"]!.reading = m.items["example/w011"]!.reading.replace("エイガ", "エーガ"); })).toBe(""));
  it("a missing item fails", () => expect(check((m) => { delete m.items["line/d1/0"]; })).toContain("audio line/d1/0: missing"));
  it("a misreading fails", () => expect(check((m) => { const id = Object.keys(m.items).find((x) => x.startsWith("pair/"))!; m.items[id]!.reading = "ニチヨウビ"; })).toContain("the engine reads"));
  it("a missing file, a changed file and a wrong size fail", () => {
    expect(check((m) => { m.items["line/d1/0"]!.file = "a/none.mp3"; })).toContain("is missing");
    expect(check((m) => { m.items["line/d1/0"]!.sha256 = "0".repeat(64); })).toContain("hash differs");
    expect(check((m) => { m.items["line/d1/0"]!.bytes = 4; })).toContain("manifest says 4");
  });
  it("the held-out voice in training material fails", () => expect(check((m) => { m.items["word/w005/s1"]!.voice = "held"; })).toContain("voice held, expected s1"));
  it("a leftover item fails", () => expect(check((m) => { m.items["word/w999/s1"] = m.items["word/w005/s1"]!; })).toContain("not used by the course"));
  it("a computer voice under a real person's word fails", () => expect(check((m) => { m.items["word/w032/kw"]!.voice = "s1"; })).toContain("voice s1, expected kw"));
  it("every recording belongs to a word, has a known speaker and is in the repository", () => {
    for (const [id, all] of Object.entries(RECORDINGS)) for (const r of all) {
      expect(id).toMatch(/^w\d{3}$/);
      expect(SPEAKERS[r.by], r.file).toBeDefined();
      expect(existsSync(recordingFile(r.file)), r.file).toBe(true);
    }
    expect(allAudioItems().filter((a) => a.recording).length).toBe(Object.values(RECORDINGS).flat().length);
  });
  it("no manifest fails a release", () => expect(plant(() => {}, { requireAudio: true }).join()).toContain("Audio: no manifest"));
  it("the audio list and the check ask for the same sounds and voices", () => {
    for (const a of allAudioItems()) expect(a.recording ? SPEAKERS[a.voiceKey] : a.accent === undefined ? SPEECH_VOICES[a.voiceKey] : VOICES[a.voiceKey], a.id).toBeDefined();
    expect(new Set(allAudioItems().map((a) => a.id)).size).toBe(allAudioItems().length);
  });
});
