/** Realistic stored progress for a scenario, produced by the app's own store and scheduler, then written to the browser's database. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createAppStore } from "../../src/app/store.ts";
import type { Store } from "../../src/platform/db.ts";
import type { Assessment, CardType, Course, Grade, Progress } from "../../src/types.ts";
import { DIST } from "./harness.ts";

export const loadCourse = (): Course => JSON.parse(readFileSync(join(DIST, "course.json"), "utf8"));
const clone = <T,>(x: T): T => structuredClone(x);

function memory(p: Progress): Store {
  return {
    load: async () => clone(p),
    commit: async (c: Parameters<Store["commit"]>[0]) => {
      for (const [k, rows] of Object.entries(c.put ?? {})) { const list = p[k as "cards"] as { id: string }[]; for (const r of clone(rows) as { id: string }[]) { const i = list.findIndex((x) => x.id === r.id); if (i < 0) list.push(r); else list[i] = r; } }
      if (c.active !== undefined) p.active = clone(c.active);
      if (c.settings) p.settings = clone(c.settings);
    },
  } as unknown as Store;
}
/** Finished in-app baseline. `heard` words count as known by ear and stay out of the new prompts. */
export function baselineDone(day: string, heard: string[] = []): Assessment[] {
  return (["base-paper", "base-audio", "base-pairs", "base-dialogue"] as const).map((id) => ({ id, startedAt: `${day}T02:00:00.000Z`, finishedAt: `${day}T03:00:00.000Z`, day, order: id === "base-audio" ? heard : [], results: id === "base-audio" ? Object.fromEntries(heard.map((w) => [w, true])) : {} }));
}
/** Plays whole sessions, one per entry of `days` (local times, Hong Kong), with the given grades. Card types not listed pass. */
export async function played(course: Course, days: string[], o: { heard?: string[]; grade?(entryId: string, type: CardType, day: number): Grade } = {}): Promise<Progress> {
  let now = new Date(`${days[0] ?? "2027-01-10T20:00:00"}+08:00`);
  const p: Progress = {
    cards: [], reviews: [], trials: [], sessions: [], issues: [], active: null, assessments: baselineDone("2027-01-10", o.heard),
    settings: { installedAt: "2027-01-10T02:00:00.000Z", onboarded: true, audioChecked: true, persisted: true, lastBackupAt: null, backupSnoozedAt: null, micAsked: false, contentVersion: course.contentVersion },
  };
  for (const [i, d] of days.entries()) {
    now = new Date(`${d}+08:00`);
    const store = createAppStore({ openStore: async () => memory(p), loadCourse: async () => course, now: () => now, requestPersist: async () => true, startOffline: () => ({ retry() {} }) } as never);
    await store.start();
    const app = () => { const v = store.view(); if (v.k !== "ready") throw new Error("Store did not open"); return v.app; }, a = store.actions;
    await a.startSession();
    for (let guard = 0; app().progress.active; guard++) {
      if (guard > 500) throw new Error("The simulated session did not end");
      const s = app().step!;
      if (s.k === "card") {
        const c = app().progress.cards.find((x) => x.id === s.cardId)!;
        now = new Date(now.getTime() + 8000);
        await (s.phase === "reask" ? a.event({ e: "reasked", cardId: c.id }) : a.grade(c.id, o.grade?.(c.entryId, c.type, i) ?? "good", { ms: 8000, replays: 0 }));
      } else if (s.k === "dialogue") {
        const x = course.dialogues.find((y) => y.id === s.dialogueId)!;
        if (s.step === "questions") for (const [index, q] of x.questions.entries()) await a.event({ e: "answer", index, choice: q.answer });
        if (s.step === "gaps") for (const [index, g] of x.gaps.entries()) await a.event({ e: "gap", index, choice: g.answer });
        await a.event({ e: "dialogueStep", from: s.step });
      } else if (s.k === "stay") { now = new Date(now.getTime() + 60_000); await (s.remainingMs > 0 ? a.event({ e: "tick", ms: 60_000 }) : a.event({ e: "leaveDialogue" })); }
      else if (s.k === "summary") await a.event({ e: "finish" });
      else await a.event(s.k === "practice" && s.phase === "practice" ? { e: "practiceDone" } : { e: "fillDone" });
    }
    await store.idle(); store.dispose();
  }
  return p;
}
export const rows = (p: Progress) => { const { settings, active, ...data } = p; return { ...data, meta: { settings, active } }; };
