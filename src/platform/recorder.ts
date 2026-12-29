import type { Recorder, RecorderState } from "./audio.contract.ts";
import { sessionForRecording } from "./audio-session.ts";

/** One temporary recording, held in memory only. iPhones record AAC in MP4, other browsers use WebM. */
const TYPES = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm"];

type Take = { stream: MediaStream; rec: MediaRecorder; chunks: Blob[]; done: Promise<void> };
let state: RecorderState = "idle", take: Take | null = null;
/** Goes up when a take is dropped, so a late permission answer is ignored. */
let turn = 0;
const listeners = new Set<(s: RecorderState) => void>();
const set = (s: RecorderState) => { if (s !== state) { state = s; for (const f of [...listeners]) f(s); } return s; };

const release = (s: MediaStream) => { for (const t of s.getTracks()) { t.onended = null; t.stop(); } };
/** Ends the recording and turns the microphone off at once. */
function close(t: Take) {
  if (take === t) take = null;
  try { if (t.rec.state !== "inactive") t.rec.stop(); } catch { /* already stopped */ }
  release(t.stream);
  sessionForRecording(false);
}

export const recorder: Recorder = {
  async start() {
    if (state === "asking" || state === "recording") return state;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return set("unsupported");
    const mine = ++turn;
    set("asking");
    sessionForRecording(true);
    let stream: MediaStream;
    // Nothing plays while recording, so echo cancelling is not needed. On iOS 27.0 it makes later sounds crackle (WebKit bug 326286).
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false } }); }
    catch (e) {
      if (mine !== turn) return state;
      sessionForRecording(false);
      const name = (e as { name?: string } | null)?.name;
      return set(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "error");
    }
    // The learner moved on while the permission question was open.
    if (mine !== turn) { release(stream); return state; }
    try {
      const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined), chunks: Blob[] = [];
      const t: Take = { stream, rec, chunks, done: new Promise((ok) => { rec.onstop = () => ok(); }) };
      const broken = () => { if (take !== t) return; close(t); set("error"); };
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.onerror = broken;
      // A phone call or another app took the microphone.
      for (const track of stream.getTracks()) track.onended = broken;
      rec.start();
      take = t;
      return set("recording");
    } catch {
      release(stream); sessionForRecording(false);
      return set("error");
    }
  },

  async stop() {
    const t = take;
    if (!t) return null;
    const mine = turn;
    close(t);
    set("idle");
    // The last piece arrives just after stopping. Do not wait forever for it.
    await Promise.race([t.done, new Promise((r) => setTimeout(r, 3000))]);
    if (mine !== turn) return null;
    if (!t.chunks.length) { set("error"); return null; }
    return new Blob(t.chunks, { type: t.rec.mimeType || t.chunks[0].type });
  },

  discard() {
    turn++;
    if (take) { take.chunks.length = 0; close(take); }
    else if (state === "asking") sessionForRecording(false);
    set("idle");
  },

  state: () => state,
  subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
};
