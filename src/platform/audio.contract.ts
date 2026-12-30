export type PlayState = "idle" | "loading" | "playing" | "error";
export type AudioSnapshot = { state: PlayState; id: string | null; error?: string };
/** Short sounds made on the phone, never speech. */
export type Effect = "right" | "wrong" | "done";
/** Implemented by src/platform/audio.ts as `export const audio: AudioEngine`. One sound at a time. */
export interface AudioEngine {
  /** Call inside a user gesture. Lets the players start by themselves from then on. Safe to call repeatedly. A sound started right after it, in the same gesture, was asked for by the learner: it silences an older effect. */
  unlock(): Promise<void>;
  /** Fetches, opens and plays. Resolves "ended", "stopped" (replaced or stopped) or "error". Never rejects. */
  play(id: string, opts?: { rate?: number }): Promise<"ended" | "stopped" | "error">;
  /** Plays a list with a pause between items. onItem runs as each starts. */
  playAll(ids: string[], opts?: { gapMs?: number; onItem?: (index: number) => void }): Promise<"ended" | "stopped" | "error">;
  playBlob(blob: Blob, id?: string): Promise<"ended" | "stopped" | "error">;
  /** Right, wrong or finished. Never sounds together with speech: it waits for the end of speech, and speech waits for its end. Left out when the learner has moved on. `step` raises the pitch. */
  effect(name: Effect, step?: number): void;
  stop(): void;
  /** Lets the phone switch its sound off, for example before the microphone opens. It comes back with the next sound. */
  rest(): void;
  /** Resolves true when every sound is ready. */
  preload(ids: string[]): Promise<boolean>;
  /** Where the silent player that keeps the phone's sound on is, in seconds. -1: it is off. The same number twice: it stands still. */
  beat(): number;
  subscribe(fn: (s: AudioSnapshot) => void): () => void;
  snapshot(): AudioSnapshot;
}
export type RecorderState = "idle" | "asking" | "recording" | "denied" | "unsupported" | "error";
/** Implemented by src/platform/recorder.ts as `export const recorder: Recorder`. */
export interface Recorder {
  start(): Promise<RecorderState>;
  /** Stops the microphone track too. */
  stop(): Promise<Blob | null>;
  discard(): void;
  state(): RecorderState;
  subscribe(fn: (s: RecorderState) => void): () => void;
}
