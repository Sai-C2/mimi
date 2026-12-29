import { useState } from "preact/hooks";
import type { App } from "../../app/contract.ts";
import { Button, Sheet, useOnce } from "../../ui/ui.tsx";
import { stepsMissing, testAnswers } from "../../lib/measures.ts";
import { stamp } from "../today/shared.tsx";

export type Preview = Extract<Awaited<ReturnType<App["actions"]["previewBackup"]>>, { ok: true }>;

/** Shows what the file holds next to what is here now. Replacing needs its own second press. */
export function RestoreSheet({ app, preview, onClose, sure: start = false }: { app: App; preview: Preview; onClose(m?: { ok: boolean; message: string }): void; /** dev gallery only */ sure?: boolean }) {
  const once = useOnce();
  const [sure, setSure] = useState(start);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<{ ok: boolean; message: string } | null>(null);
  const p = app.progress, s = preview.summary;
  const rows: [string, number, number][] = [["Sessions", s.sessions, p.sessions.length], ["Cards", s.cards, p.cards.length], ["Reviews", s.reviews, p.reviews.length], ["Sound pair trials", s.trials, p.trials.length], ["Test answers", s.answers, testAnswers(p.assessments)]];
  const lost = stepsMissing(p.assessments, preview.backup.assessments);
  const gone = (["sessions", "reviews", "trials"] as const).some((k) => { const has = new Set(preview.backup[k].map((x) => x.id)); return p[k].some((x) => !has.has(x.id)); });
  const less = lost > 0 || gone || rows.some(([, a, b]) => a < b);
  return (
    <Sheet title={sure ? "Replace your progress?" : "Restore this backup?"} onClose={() => !busy && onClose()}>
      <p class="muted">The file is complete. It was saved on <span class="nb">{stamp(s.exportedAt)}</span>.</p>
      {!sure && <p class="small muted">Only checking the file? Close this sheet. Nothing here changes.</p>}
      {!sure && <table class="tbl"><caption class="vh">Backup file compared with this iPhone</caption>
        <thead><tr><th scope="col"><span class="vh">Data</span></th><th scope="col">In the file</th><th scope="col">Here now</th></tr></thead>
        <tbody>{rows.map(([l, a, b]) => <tr key={l}><th scope="row">{l}</th><td>{a}</td><td class="muted">{b}</td></tr>)}</tbody>
      </table>}
      {sure ? (
        <>
          <div class="note warn" role="alert"><p>Everything here now is deleted and replaced by the file. This can't be undone.</p></div>
          <div class="stack g3">
            <Button class="btn-fill-danger" disabled={busy} onClick={() => once(async () => { setBusy(true); const r = await app.actions.restoreBackup(preview.backup); setBusy(false); onClose(r); })}>{busy ? "Restoring" : "Replace my progress"}</Button>
            <Button variant="secondary" block disabled={busy} onClick={() => onClose()}>Keep what is here</Button>
          </div>
        </>
      ) : (
        <>
          {less && <p class="note warn small">{lost ? `This iPhone has ${lost} ${lost === 1 ? "step" : "steps"} of your tests that the file does not have.` : "This iPhone has progress that the file does not have."} You would lose that.</p>}
          {saved && <p class={`note small ${saved.ok ? "good" : "warn"}`} role="status">{saved.message}</p>}
          <div class="stack g3">
            <Button onClick={() => setSure(true)}>Continue</Button>
            <Button variant="quiet" block onClick={() => once(async () => setSaved(await app.actions.exportBackup()))}>Back up what is here first</Button>
          </div>
        </>
      )}
    </Sheet>
  );
}
