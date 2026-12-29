/**
 * VOICEVOX voices for the sound pairs only. Pairs need different speakers with exact lengths and accents, which this engine lets us set by hand.
 * Everything else is said by real people (recordings.ts) or by the voices in speech.ts.
 */
export const VOICES: Record<string, { style: number; name: string; manner: string; female: boolean; use: "training" | "held-out test voice" }> = {
  f1: { style: 9, name: "波音リツ", manner: "ノーマル", female: true, use: "training" }, f2: { style: 74, name: "琴詠ニア", manner: "ノーマル", female: true, use: "training" },
  m1: { style: 39, name: "玄野武宏", manner: "喜び", female: false, use: "training" }, m2: { style: 83, name: "青山龍星", manner: "喜び", female: false, use: "training" },
  held: { style: 119, name: "夜語トバリ", manner: "明るい", female: true, use: "held-out test voice" },
};
export const VOICE_ENGINE = "VOICEVOX Engine 0.27.0";
