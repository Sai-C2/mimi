/** A tiny stand-in for the app: real offline, database, audio and recorder modules, no screens. Never part of a release build. */
import { audio } from "../../../src/platform/audio.ts";
import { openStore } from "../../../src/platform/db.ts";
import { checkForUpdate, startOffline } from "../../../src/platform/offline.ts";
import { recorder } from "../../../src/platform/recorder.ts";

declare const __RELEASE__: string;
const offline = startOffline((s) => { document.getElementById("state")!.textContent = JSON.stringify(s); });
document.getElementById("play")!.addEventListener("click", () => {
  delete document.body.dataset.played;
  void audio.unlock();
  void audio.play("tone").then((r) => { document.body.dataset.played = r; });
});
Object.assign(window, { fixture: { release: __RELEASE__, offline, checkForUpdate, openStore, audio, recorder } });
