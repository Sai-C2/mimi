/** Mimi's own player, unchanged, for the sound test page. */
import { audio } from "../../src/platform/audio.ts";
(globalThis as unknown as { mimi: typeof audio }).mimi = audio;
