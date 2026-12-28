/**
 * iOS 16.4 and later let a web app say what its sound is for. "playback" is heard with the mute switch on.
 * "play-and-record" is needed before the microphone opens, and is quieter, so it is only held while recording.
 */
type Session = { type: string };
let recording = false;

function apply() {
  const s = (navigator as { audioSession?: Session }).audioSession, type = recording ? "play-and-record" : "playback";
  if (!s || s.type === type) return;
  try { s.type = type; } catch { /* The phone keeps its default. */ }
}
export const sessionForPlayback = apply;
export function sessionForRecording(on: boolean) {
  recording = on;
  apply();
}
