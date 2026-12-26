/**
 * Corrections to what the engine's text analyser proposes. Applied in order to its AquesTalk-style notation
 * (`'` pitch drop, `/` phrase break, `、` pause, `_` devoiced vowel, `？` rise) before synthesis.
 * Every correction keeps the stored reading. The build warns when a rule is never used; report.json lists where each one was used.
 * Accents follow the standard Tokyo pattern as found in accent dictionaries, written down from knowledge, not checked by a native speaker.
 */
export type Fix = { id: string; from: RegExp; to: string; reason: string; kind: "reading" | "accent" | "phrasing" };

export const FIXES: Fix[] = [
  // Readings the analyser gets wrong, or spells with a separate i where speech has a long e.
  { id: "joubu", kind: "reading", from: /^ジョ'ウフ$/, to: "ジョオブ'", reason: "丈夫 alone was read じょうふ. The course teaches じょうぶ (flat)." },
  { id: "shizuka", kind: "reading", from: /^シ'ズカカ$/, to: "シ'ズカ", reason: "静か alone was read しずかか." },
  { id: "atm", kind: "reading", from: /エイティイ/g, to: "エエティイ", reason: "ＡＴＭ is said エーティーエム with a long e." },
  { id: "kirei", kind: "reading", from: /キ'レイ/g, to: "キ'レエ", reason: "きれい is said with a long e in normal speech, like えいが, which the analyser already does." },

  // Accents.
  { id: "nanji", kind: "accent", from: /ナン'ジ/g, to: "ナ'ンジ", reason: "何時 drops after な. ん cannot carry the drop." },
  { id: "juuji", kind: "accent", from: /ジュウ'ジ/g, to: "ジュ'ウジ", reason: "十時 drops after じゅ. The second half of a long vowel cannot carry the drop." },
  { id: "senen", kind: "accent", from: /(ッセ|ンゼ)ン'エン/g, to: "$1'ンエン", reason: "八千円 and 三千円 drop after せ / ぜ. ん cannot carry the drop." },
  { id: "sanjuppun", kind: "accent", from: /サンジュッ'プン/g, to: "サンジュ'ップン", reason: "三十分 drops after じゅ. っ cannot carry the drop." },
  { id: "sannin", kind: "accent", from: /サン'ニン/g, to: "サンニ'ン", reason: "三人 drops after に." },
  { id: "juuichiji", kind: "accent", from: /ジュウ'\/イチ'ジ/g, to: "ジュウイチ'ジ", reason: "十一時 is one word with one drop, after ち." },
  { id: "juuniji", kind: "accent", from: /ジュウ'\/ニ'ジ/g, to: "ジュウニ'ジ", reason: "十二時 is one word with one drop, after に." },
  { id: "hirugohan", kind: "accent", from: /ヒル'\/ゴ'ハン/g, to: "ヒルゴ'ハン", reason: "昼ご飯 is one word with one drop, after ご." },
  { id: "mainichi", kind: "accent", from: /^マイニチ'$/, to: "マ'イニチ", reason: "毎日 drops after ま. The analyser does this inside sentences but not for the word alone." },
  { id: "mainichi-nihongo", kind: "accent", from: /マイニチ'ニホンゴオ/g, to: "マ'イニチ/ニホンゴオ'", reason: "毎日 and 日本語 are separate phrases." },
  { id: "mainichi-game", kind: "accent", from: /マイニチゲ'エム/g, to: "マ'イニチ/ゲ'エム", reason: "毎日 and ゲーム are separate phrases." },
  { id: "mainichi-renshuu", kind: "accent", from: /マイニチレ'ンシュウ/g, to: "マ'イニチ/レンシュウ'", reason: "毎日 and 練習 are separate phrases, and 練習 is flat." },
  { id: "chizu", kind: "accent", from: /チズワアリマセ'ン/g, to: "チ'ズワ/アリマセ'ン", reason: "地図 lost its own drop when joined to ありません." },
  { id: "ano-kuroi", kind: "accent", from: /アノクロイ'/g, to: "アノクロ'イ", reason: "黒い drops after ろ." },
  { id: "osake", kind: "accent", from: /オ'サケニ/g, to: "オサケニ'", reason: "お酒 is flat." },
  { id: "dete", kind: "accent", from: /デテ'/g, to: "デ'テ", reason: "出て drops after で." },
  { id: "mai", kind: "accent", from: /マイ'？/g, to: "マ'イ？", reason: "The name Mai drops after ま." },
  { id: "yama", kind: "accent", from: /レ_ストラン'ヤマデ/g, to: "レ'_ストラン/ヤマ'デ", reason: "The restaurant's name must be heard as レストラン plus やま." },
  { id: "kotoba-nai", kind: "accent", from: /コトバ'ワナイ/g, to: "コトバ'ワ/ナ'イ", reason: "ない needs its own phrase so the question can rise on it." },

  // Phrasing: words that are said in one breath group were split, which restarts the melody.
  { id: "noun-suru", kind: "phrasing", from: /(レンシュウ|ケッコン|デンワ|ベンキョオ|ヨヤ_ク|オネガイ)'\/(?=_?シ)/g, to: "$1", reason: "Noun plus する is one phrase." },
  { id: "te-iru-flat", kind: "phrasing", from: /(_?シテ|ライテ|ラッテ)'\/イル/g, to: "$1イル", reason: "て-form plus いる is one phrase. After a flat verb it stays flat." },
  { id: "te-iru-drop", kind: "phrasing", from: /(ミ'テ|フ'ッテ|シ'ッテ)\/イル(ヨ?)'/g, to: "$1イル$2", reason: "て-form plus いる is one phrase. The verb's own drop is the only one." },
  { id: "te-kudasai", kind: "phrasing", from: /(オイ|イッ|ヨン|_?シ)テ'\/クダサ'イ/g, to: "$1テクダサ'イ", reason: "A flat て-form plus ください is one phrase." },
  { id: "kono-ano", kind: "phrasing", from: /(^|[、/])([コア])ノ'\/(?=[^、/])/g, to: "$1$2ノ", reason: "この and あの lean on the next word." },
];

/** Final pause lengths in seconds, before speed. The engine's own guesses vary from 0.17 to 0.61 for the same mark. */
export const PAUSE = { comma: 0.24, sentence: 0.45 } as const;
/** Lines that need another comma. ta3 only voices the rising た clearly after the long pause the engine itself proposed here. */
export const COMMA_FOR: Record<string, number> = { "かばん、あった？": 0.6 };

/** Sentences that end in か are questions in these dialogues, so they end in a rise like 見る？ does. */
export const spokenText = (text: string): string => text.replace(/か。/g, "か？");

/**
 * Question endings. The engine's own rise adds 0.15 s of the last vowel, e^0.3 higher. Some voices turn that into a whisper with no melody,
 * so the build measures every question and works down this list until the rise can be measured.
 * `up` natural-log pitch step, `length` of the added vowel, `floor` how far under the sentence's median pitch the last beat may start (null = leave it),
 * `hold` shortest last vowel, `voiced` also says the vowel before the last beat aloud instead of whispering it.
 */
export type Rise = { up: number; length: number; floor: number | null; hold: number; voiced?: boolean };
export const RISES: Rise[] = [
  { up: 0.3, length: 0.15, floor: null, hold: 0 },
  { up: 0.3, length: 0.15, floor: 0.12, hold: 0 },
  { up: 0.4, length: 0.15, floor: 0.12, hold: 0 },
  { up: 0.4, length: 0.2, floor: 0.05, hold: 0 },
  { up: 0.3, length: 0.2, floor: -0.1, hold: 0.1 },
  { up: 0.3, length: 0.2, floor: -0.2, hold: 0.1 },
  { up: 0.45, length: 0.2, floor: -0.1, hold: 0.18 },
  { up: 0.3, length: 0.2, floor: -0.3, hold: 0.2 },
  { up: 0.45, length: 0.2, floor: 0, hold: 0.14 },
  { up: 0.45, length: 0.2, floor: 0.1, hold: 0.1 },
  { up: 0.6, length: 0.24, floor: 0, hold: 0.18 },
  { up: 0.4, length: 0.24, floor: -0.3, hold: 0.14 },
  { up: 0.4, length: 0.2, floor: 0.05, hold: 0.1, voiced: true },
  { up: 0.5, length: 0.24, floor: 0, hold: 0.14, voiced: true },
];
/** Semitones. Under this a listener may take the question for a statement; over the top it sounds like astonishment. */
export const RISE_RANGE = [2.5, 11] as const;

/**
 * Phoneme lengths for the minimal pairs, in seconds. Both words of a pair share the average length of every sound they have in common,
 * so the only difference in timing is the one being trained. Where the accents match they also share one melody: the engine put きって up to
 * six semitones above きて, which would have let a learner answer from the tune.
 * Without this the engine sometimes made おばさん nearly as long as おばあさん.
 */
export const PAIR_LENGTHS = {
  /** Extra beat of a long vowel. */ long: 0.1,
  /** Silence of っ. */ sokuon: 0.12,
  /** Beat of ん, and at least this much longer than the な/に sound it replaces. */ nasal: 0.1, nasalOverOnset: 0.09,
  /** ら is a quick tap, な a held murmur. */ tapMax: 0.045, murmurMin: 0.075,
} as const;
/** Length of the trained sound, set by hand where the measured difference was too small. Key: `<pairId>/<side>/<voice>`. */
export const PAIR_SOUND: Record<string, { seconds: number; /** Natural-log pitch of each beat, when the engine's own is too low to carry the sound. */ pitches?: number[]; reason: string }> = {
  "voicing-1/b/f1": { seconds: 0.1, reason: "f1 said で with no hum before the release, almost like て. At this length it hums first." },
  "voicing-2/b/f1": { seconds: 0.1, reason: "f1 said だ with no hum before the release. At this length it hums first." },
  "voicing-6/a/f1": { seconds: 0.08, reason: "f1's パ had little breath after the release." },
  "voicing-7/a/f1": { seconds: 0.08, reason: "f1's た had little breath after the release." },
  "voicing-7/b/f1": { seconds: 0.1, reason: "f1 said だ with no hum before the release. At this length it hums first." },
  "voicing-7/a/f2": { seconds: 0.05, reason: "f2's た had little breath after the release at the engine's length." },
  "voicing-8/b/f1": { seconds: 0.06, reason: "f1 said で with no hum before the release. At this length it hums first." },
  "voicing-8/b/m2": { seconds: 0.06, reason: "m2 said で with no hum before the release. At this length it hums first." },
  "voicing-8/a/f1": { seconds: 0.06, reason: "f1's て had little breath after the release." },
  "long-1/b/held": { seconds: 0.14, reason: "The long あ came out shorter than in the other voices." },
  "long-4/b/m2": { seconds: 0.13, reason: "m2 lets word endings fade, which hid part of the long あ." },
  "long-7/b/f2": { seconds: 0.15, reason: "f2 stretched くろ, so くろう needed a clearer long お." },
  "long-7/a/m2": { seconds: 0.13, pitches: [4.95, 4.75], reason: "m2 let くろ sink so low that its ending was barely voiced." },
  "long-7/b/m2": { seconds: 0.13, pitches: [4.95, 4.75, 4.72], reason: "m2 let the long お sink so low that it was barely voiced, whatever its length." },
  "long-8/a/m2": { seconds: 0.12, reason: "m2 stretched ご on its own until it was as long as ごう." },
  "long-8/b/m2": { seconds: 0.2, pitches: [4.78, 4.7], reason: "m2 said ごう so low that the second half was barely voiced." },
  "nasal-1/b/m2": { seconds: 0.21, reason: "m2 made ん here no longer than the に of あに." },
  "nasal-4/b/m2": { seconds: 0.13, reason: "m2's ん was short against the other voices." },
  "nasal-5/b/m2": { seconds: 0.2, reason: "m2's ん was short against the other voices." },
  "nasal-6/b/m2": { seconds: 0.15, reason: "m2's ん was too short to measure." },
  "nasal-8/b/m2": { seconds: 0.17, reason: "m2's ん was too short to measure." },
  "ra-na-3/b/m1": { seconds: 0.1, reason: "m1's な hummed no longer than its ら." },
  "ra-na-4/b/m1": { seconds: 0.1, reason: "m1's な hummed only a little longer than its ら." },
  "ra-na-6/b/f2": { seconds: 0.1, reason: "f2's な hummed only a little longer than its ら." },
  "ra-na-8/b/f2": { seconds: 0.14, reason: "f2 starts な softly, so the hum was too short to measure." },
};
