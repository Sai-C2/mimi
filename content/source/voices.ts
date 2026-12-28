/**
 * VOICEVOX voices, chosen by the owner for a bright, lively manner. The first four train the ear; the rest never appear in practice.
 * On 28 December 2026 the owner picked 波音リツ for the women's words and sentences, "but a bit more enthusiastic": the melody is stretched more, the pitch stays that of a grown woman.
 * Before that 春日部つむぎ, 猫使アル and 猫使ビィ sounded like a child or cracked inside vowels. `f2` speaks only in pair practice, which needs four different speakers.
 * `melody` stretches the rise and fall of sentences. The words of the pair tests keep the engine's own.
 */
export const VOICES: Record<string, { style: number; name: string; manner: string; female: boolean; melody: number; use: "training" | "held-out test voice" | "test dialogues only" }> = {
  f1: { style: 9, name: "波音リツ", manner: "ノーマル", female: true, melody: 1.5, use: "training" }, f2: { style: 74, name: "琴詠ニア", manner: "ノーマル", female: true, melody: 1, use: "training" },
  m1: { style: 39, name: "玄野武宏", manner: "喜び", female: false, melody: 1.15, use: "training" }, m2: { style: 83, name: "青山龍星", manner: "喜び", female: false, melody: 1, use: "training" },
  held: { style: 119, name: "夜語トバリ", manner: "明るい", female: true, melody: 1, use: "held-out test voice" },
  ta1: { style: 107, name: "東北ずん子", manner: "ノーマル", female: true, melody: 1.15, use: "test dialogues only" }, ta2: { style: 24, name: "WhiteCUL", manner: "たのしい", female: true, melody: 1.15, use: "test dialogues only" },
  ta3: { style: 12, name: "白上虎太郎", manner: "ふつう", female: false, melody: 1, use: "test dialogues only" },
};
export const VOICE_ENGINE = "VOICEVOX Engine 0.27.0";
