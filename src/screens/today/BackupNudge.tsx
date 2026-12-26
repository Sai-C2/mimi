import { useState } from "preact/hooks";
import type { App } from "../../app/contract.ts";
import { diffDays, studyDay } from "../../lib/days.ts";
import { Button, useOnce } from "../../ui/ui.tsx";

/** Due when the last backup is more than 7 days old, or never made after two sessions. "Later" hides it until the next study day. */
export function backupDue(app: App): string | null {
  const { lastBackupAt, backupSnoozedAt } = app.progress.settings;
  if (backupSnoozedAt && studyDay(new Date(backupSnoozedAt)) === app.day) return null;
  if (!lastBackupAt) return app.progress.sessions.length >= 2 ? "Your progress has no backup yet." : null;
  const age = diffDays(studyDay(new Date(lastBackupAt)), app.day);
  return age > 7 ? `Your last backup was ${age} days ago.` : null;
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
