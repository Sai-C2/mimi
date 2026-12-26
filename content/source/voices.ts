/** VOICEVOX Nemo style ids. The first four train the ear; the rest never appear in practice. */
export const VOICES: Record<string, { style: number; name: string; use: "training" | "held-out test voice" | "test dialogues only" }> = {
  f1: { style: 10005, name: "女声1", use: "training" }, f2: { style: 10007, name: "女声2", use: "training" },
  m1: { style: 10001, name: "男声1", use: "training" }, m2: { style: 10000, name: "男声2", use: "training" },
  held: { style: 10004, name: "女声3", use: "held-out test voice" },
  ta1: { style: 10003, name: "女声4", use: "test dialogues only" }, ta2: { style: 10008, name: "女声5", use: "test dialogues only" }, ta3: { style: 10002, name: "男声3", use: "test dialogues only" },
};
export const VOICE_ENGINE = "VOICEVOX Nemo Engine 0.26.0";
