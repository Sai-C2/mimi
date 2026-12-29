import { useState } from "preact/hooks";
import type { App } from "../../app/contract.ts";
import { diffDays, studyDay } from "../../lib/days.ts";
import { testAnswers } from "../../lib/measures.ts";
import { Button, useOnce } from "../../ui/ui.tsx";

/** The word check is long and cannot be repeated fairly, so it is worth a backup before the first session. */
const WORTH_SAVING = 20;
/** Due when the last backup is 7 or more days old, or never made after two sessions or 20 answers of the word check. "Later" hides it until the next study day. */
export function backupDue(app: App): string | null {
  const { lastBackupAt, backupSnoozedAt } = app.progress.settings;
  if (backupSnoozedAt && studyDay(new Date(backupSnoozedAt)) === app.day) return null;
  const check = app.progress.assessments.find((a) => a.id === "base-audio"), answers = check ? testAnswers([check]) : 0;
  // A backup from before the word check holds none of its answers.
  if (check && answers >= WORTH_SAVING && (!lastBackupAt || lastBackupAt < check.startedAt)) return `Your word check has ${answers} answers and no confirmed backup yet.`;
  if (!lastBackupAt) return app.progress.sessions.length >= 2 ? "Your progress has no confirmed backup yet." : null;
  const age = diffDays(studyDay(new Date(lastBackupAt)), app.day);
  return age >= 7 ? `Your last backup was ${age} days ago.` : null;
}
export function BackupNudge({ app }: { app: App }) {
  const once = useOnce();
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const due = backupDue(app);
  if (msg?.ok) return <p class="nudge" role="status" style={{ minHeight: "52px" }}>{msg.message}</p>;
  if (!due) return null;
  return (
    <div class="nudge">
      <p class="grow">{msg ? <span class="rust" role="alert">{msg.message}</span> : due}</p>
      <Button variant="quiet" small onClick={() => once(async () => setMsg(await app.actions.exportBackup()))}>Back up</Button>
      <Button variant="quiet" small class="later" onClick={() => void app.actions.saveSettings({ backupSnoozedAt: new Date().toISOString() })}>Later</Button>
    </div>
  );
}
