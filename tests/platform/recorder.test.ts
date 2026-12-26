import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Recorder, RecorderState } from "../../src/platform/audio.contract.ts";

const mic = { answer: "allow" as "allow" | string, wait: null as null | Promise<void>, session: { type: "playback" }, atRequest: "", tracks: [] as FakeTrack[], types: ["audio/mp4"], data: "sound" };
class FakeTrack { live = true; onended: null | (() => void) = null; stop() { this.live = false; } }
class FakeMediaRecorder {
  static isTypeSupported = (t: string) => mic.types.includes(t);
  state = "inactive"; mimeType: string; onstop: null | (() => void) = null; ondataavailable: null | ((e: { data: Blob }) => void) = null; onerror: null | (() => void) = null;
  constructor(_s: unknown, o?: { mimeType: string }) { this.mimeType = o?.mimeType ?? ""; }
  start() { this.state = "recording"; }
  stop() { this.state = "inactive"; setTimeout(() => { this.ondataavailable?.({ data: new Blob([mic.data], { type: this.mimeType }) }); this.onstop?.(); }, 5); }
}
let recorder: Recorder, seen: RecorderState[];
beforeEach(async () => {
  Object.assign(mic, { answer: "allow", wait: null, session: { type: "playback" }, atRequest: "", tracks: [], types: ["audio/mp4"], data: "sound" });
  vi.stubGlobal("navigator", { audioSession: mic.session, mediaDevices: { async getUserMedia() {
    mic.atRequest = mic.session.type;
    if (mic.wait) await mic.wait;
    if (mic.answer !== "allow") throw new DOMException("no", mic.answer);
    const t = new FakeTrack(); mic.tracks.push(t);
    return { getTracks: () => [t] };
  } } });
  vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
  vi.resetModules();
  ({ recorder } = await import("../../src/platform/recorder.ts"));
  seen = []; recorder.subscribe((s) => seen.push(s));
});
afterEach(() => vi.unstubAllGlobals());

describe("recorder", () => {
  it("records, turns the microphone off at once and hands back one file", async () => {
    expect(await recorder.start()).toBe("recording");
    expect(mic.atRequest).toBe("play-and-record");
    const p = recorder.stop();
    expect(mic.tracks[0].live).toBe(false);
    expect(mic.session.type).toBe("playback");
    const blob = await p;
    expect([await blob!.text(), blob!.type]).toEqual(["sound", "audio/mp4"]);
    expect(seen).toEqual(["asking", "recording", "idle"]);
    expect(await recorder.stop()).toBeNull();
  });
  it("falls back to WebM, then to the browser's own choice", async () => {
    mic.types = ["audio/webm"]; await recorder.start();
    expect((await recorder.stop())!.type).toBe("audio/webm");
    mic.types = []; expect(await recorder.start()).toBe("recording");
    expect(await recorder.stop()).not.toBeNull();
  });
  it("says permission was denied, and works once it is given", async () => {
    mic.answer = "NotAllowedError";
    expect(await recorder.start()).toBe("denied");
    expect(mic.session.type).toBe("playback");
    mic.answer = "allow";
    expect(await recorder.start()).toBe("recording");
  });
  it("tells other failures apart", async () => {
    mic.answer = "NotFoundError"; expect(await recorder.start()).toBe("error");
    vi.stubGlobal("MediaRecorder", undefined); expect(await recorder.start()).toBe("unsupported");
  });
  it("closes a microphone that was allowed after the learner moved on", async () => {
    let allow!: () => void;
    mic.wait = new Promise((r) => { allow = r; });
    const p = recorder.start();
    recorder.discard(); allow(); await p;
    expect(mic.tracks[0].live).toBe(false);
    expect(recorder.state()).toBe("idle");
    expect(mic.session.type).toBe("playback");
  });
  it("drops a discarded take, even while it is being finished", async () => {
    await recorder.start();
    const p = recorder.stop(); recorder.discard();
    expect(await p).toBeNull();
    await recorder.start(); recorder.discard();
    expect(mic.tracks.every((t) => !t.live)).toBe(true);
    expect(await recorder.stop()).toBeNull();
  });
  it("reports an error when a call takes the microphone, and can start again", async () => {
    await recorder.start(); mic.tracks[0].onended!();
    expect(recorder.state()).toBe("error");
    expect(await recorder.start()).toBe("recording");
  });
  it("reports an empty recording", async () => {
    mic.data = ""; await recorder.start();
    expect(await recorder.stop()).toBeNull();
    expect(recorder.state()).toBe("error");
  });
});
