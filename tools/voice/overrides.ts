/** Settings of the sound pairs that are not left to the engine, and what counts as a question. */
/** Sentences that end in か are questions in these dialogues, so they must end in a rise like 見る？ does. */
export const spokenText = (text: string): string => text.replace(/か。/g, "か？");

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
  "voicing-1/b/m1": { seconds: 0.08, reason: "m1 said で with no hum before the release. At this length it hums first." },
  "voicing-2/b/m1": { seconds: 0.08, reason: "m1 said だ with no hum before the release. At this length it hums first." },
  "voicing-3/b/m1": { seconds: 0.08, reason: "m1 said ぎ with no hum before the release. At this length it hums first." },
  "voicing-4/b/m1": { seconds: 0.08, reason: "m1 said が with no hum before the release. At this length it hums first." },
  "voicing-7/b/m1": { seconds: 0.08, reason: "m1 said だ with no hum before the release. At this length it hums first." },
  "voicing-8/b/m1": { seconds: 0.08, reason: "m1 said で with no hum before the release. At this length it hums first." },
  "voicing-1/b/m2": { seconds: 0.06, reason: "m2 said で with no hum before the release. At this length it hums first." },
  "voicing-8/b/m2": { seconds: 0.06, reason: "m2 said で with no hum before the release. At this length it hums first." },
  "voicing-1/b/held": { seconds: 0.08, reason: "held said で with no hum before the release. At this length it hums first." },
  "voicing-8/b/held": { seconds: 0.08, reason: "held said で with no hum before the release. At this length it hums first." },
  "voicing-2/b/held": { seconds: 0.1, reason: "held said だ with no hum before the release. At this length it hums first." },
  "voicing-1/b/f2": { seconds: 0.08, reason: "f2 said で with no hum before the release. At this length it hums first." },
  "voicing-3/b/f2": { seconds: 0.08, reason: "f2 said ぎ with no hum before the release. At this length it hums first." },
  "voicing-4/b/f2": { seconds: 0.08, reason: "f2 said が with no hum before the release. At this length it hums first." },
  "voicing-6/b/f2": { seconds: 0.08, reason: "f2 said ば with no hum before the release. At this length it hums first." },
  "voicing-7/b/f2": { seconds: 0.12, reason: "f2 said だ with no hum before the release. At this length it hums first." },
  "voicing-8/b/f2": { seconds: 0.08, reason: "f2 said で with no hum before the release. At this length it hums first." },
  "voicing-7/b/f1": { seconds: 0.1, reason: "f1 said だ with no hum before the release. At this length it hums first." },
  "voicing-8/b/f1": { seconds: 0.08, reason: "f1 said で with no hum before the release. At this length it hums first." },
  "ra-na-3/b/f1": { seconds: 0.13, reason: "f1 said な almost as shortly as ら. A longer murmur keeps them apart." },
  "ra-na-4/b/f1": { seconds: 0.13, reason: "f1 said な almost as shortly as ら. A longer murmur keeps them apart." },
};
