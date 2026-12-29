import { render } from "preact";
import "./styles/app.css";
import "./styles/session.css";
import "./styles/screens.css";
import "./app/shell.css";
import { Root } from "./app/App.tsx";
import { createAppStore } from "./app/store.ts";
import { makeBackup, readBackup, shareBackup } from "./platform/backup.ts";
import { openStore } from "./platform/db.ts";
import { isStandalone, requestPersist } from "./platform/env.ts";
import { startOffline } from "./platform/offline.ts";
import { alone, takeOver } from "./platform/window.ts";
import type { Course } from "./types.ts";

async function loadCourse(): Promise<Course> {
  const r = await fetch(new URL("course.json", document.baseURI));
  if (!r.ok) throw new Error(`course.json: ${r.status}`);
  return r.json();
}

/** A Safari tab has separate storage from the Home Screen app, so a tab opens no database and downloads no lessons. */
const store = isStandalone()
  ? createAppStore({ openStore: () => openStore(), loadCourse, now: () => new Date(), startOffline, requestPersist, makeBackup, readBackup, shareBackup, takeOver, alone })
  : null;

render(<Root store={store} />, document.getElementById("app")!);

if (store) {
  void store.start();
  document.addEventListener("visibilitychange", () => void (document.visibilityState === "hidden" ? store.hidden() : store.shown()));
  window.addEventListener("pagehide", () => void store.hidden());
  window.addEventListener("pageshow", () => void store.shown());
}
