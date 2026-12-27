import { useRef, useState } from "preact/hooks";
import type { App } from "../../app/contract.ts";
import { diffDays, studyDay } from "../../lib/days.ts";
import { audio } from "../../platform/audio.ts";
import { feedback, setEffects } from "../../ui/feedback.ts";
import { Icon } from "../../ui/icons.tsx";
import { Button, Meter, Screen, Sheet, plural, useOnce } from "../../ui/ui.tsx";
import { useSoundCheck } from "../install/SoundCheck.tsx";
import { ago, mb, stamp } from "../today/shared.tsx";
import { RestoreSheet, type Preview } from "./RestoreSheet.tsx";
import "../../styles/screens.css";

export function SettingsScreen({ app }: { app: App }) {
  return (
    <Screen class="with-tabs">
      <h1 class="h1">Settings</h1>
      <Backup app={app} />
      <Offline app={app} />
      <Sound app={app} />
      <Typing app={app} />
      <Reports app={app} />
      <Recordings />
      <About app={app} />
      <Credits app={app} />
    </Screen>
  );
}

function Backup({ app }: { app: App }) {
  const once = useOnce();
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [reading, setReading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const last = app.progress.settings.lastBackupAt;
  const days = last ? diffDays(studyDay(new Date(last)), app.day) : null;
  const open = async (f: File | undefined) => {
    if (!f) return;
    setMsg(null); setReading(true);
    const r = await app.actions.previewBackup(f);
    setReading(false);
    if (file.current) file.current.value = "";
    if (r.ok) setPreview(r); else setMsg(r);
  };
  return (
    <section class="sect" aria-labelledby="s-b">
      <h2 class="sect-h" id="s-b">Backup</h2>
      <div class="rows">
        <div class="kv"><span>Last backup</span><span>{last ? <>{ago(days!)}<span class="small" style={{ display: "block" }}>{stamp(last)}</span></> : "Never"}</span></div>
        <button type="button" class="act" onClick={() => once(async () => setMsg(await app.actions.exportBackup()))}><Icon name="share" /><span class="grow">Save a backup file</span><Icon name="chevron" /></button>
        <button type="button" class="act" disabled={reading} onClick={() => file.current?.click()}><Icon name="restore" /><span class="grow">{reading ? "Checking the file" : "Restore from a backup"}</span><Icon name="chevron" /></button>
      </div>
      <input ref={file} type="file" accept="application/json,.json" class="vh" tabIndex={-1} aria-hidden="true" onChange={(e) => void open(e.currentTarget.files?.[0])} />
      {msg && <p class={`note small ${msg.ok ? "good" : "warn"}`} role={msg.ok ? "status" : "alert"}>{msg.message}</p>}
      <p class="small muted measure">Choose Save to Files or iCloud Drive in the share sheet. Mimi reminds you after 7 days.{app.progress.settings.persisted === false ? " iPhone did not promise to keep Mimi's data, so backups matter more." : ""}</p>
      {preview && <RestoreSheet app={app} preview={preview} onClose={(m) => { setPreview(null); if (m) setMsg(m); }} />}
    </section>
  );
}

function Offline({ app }: { app: App }) {
  const o = app.offline, part = o.bytesTotal ? o.bytesDone / o.bytesTotal : o.total ? o.done / o.total : 0;
  const text = { ready: "Ready", starting: "Checking", downloading: `${Math.floor(part * 100)}%`, error: "Stopped", unsupported: "Not available" }[o.status];
  return (
    <section class="sect" aria-labelledby="s-o">
      <h2 class="sect-h" id="s-o">Offline use</h2>
      <div class="rows">
        <div class="kv"><span>Course and audio</span><span class="num">{o.status === "ready" ? <span class="ok pine"><Icon name="check" class="i16" />{text}</span> : text}</span></div>
        {o.total > 0 && <div class="kv"><span>Stored on this iPhone</span><span class="num">{o.status === "ready" ? `${o.total} files` : `${o.done} of ${o.total} files`}{o.bytesTotal ? <span class="small" style={{ display: "block" }}>{o.status === "ready" ? mb(o.bytesTotal) : `${mb(o.bytesDone)} of ${mb(o.bytesTotal)}`} MB</span> : null}</span></div>}
      </div>
      {o.status === "downloading" && <Meter value={part} label="Offline download" />}
      {o.status === "error" && <div class="note warn stack g2" role="alert"><p>{o.error ?? "The connection was lost during the download."}</p><p class="small muted">Files that already arrived are kept. Connect to Wi-Fi and try again.</p><div><Button variant="secondary" small icon="replay" onClick={app.actions.retryOffline}>Try again</Button></div></div>}
      {o.status === "unsupported" && <p class="note warn small" role="alert">This browser can't store the course. Open Mimi from its Home Screen icon.</p>}
      {(o.status === "downloading" || (o.status === "ready" && !o.updateReady)) && o.error && <p class="note small" role="status">{o.error}</p>}
      {o.updateReady && <p class="note good small" role="status">A new version is downloaded and checked. Close Mimi completely and open it again to use it. Your progress stays.</p>}
      {o.status === "ready" && <p class="small muted">You can study in airplane mode.</p>}
    </section>
  );
}

function Sound({ app }: { app: App }) {
  const effects = app.progress.settings.effects !== false;
  const [open, setOpen] = useState(false);
  return (
    <section class="sect" aria-labelledby="s-s">
      <h2 class="sect-h" id="s-s">Sound</h2>
      <div class="rows"><button type="button" class="act" onClick={() => setOpen(true)}><Icon name="wave" /><span class="grow">Check the sound</span><Icon name="chevron" /></button>
        <div class="row between"><div class="grow" id="fx-l"><p>Sound effects</p><p class="small muted">A chime for a right answer, a low tone for a wrong one. The day 0 and day 15 tests never tell.</p></div><button type="button" class="switch" role="switch" aria-checked={effects} aria-labelledby="fx-l" onClick={() => { void audio.unlock(); setEffects(!effects); if (!effects) feedback.done(); void app.actions.saveSettings({ effects: !effects }); }} /></div>
      </div>
      {open && <SoundSheet app={app} onClose={() => { audio.stop(); setOpen(false); }} />}
    </section>
  );
}
function Typing({ app }: { app: App }) {
  const on = app.progress.settings.keys !== false;
  return (
    <section class="sect" aria-labelledby="s-t">
      <h2 class="sect-h" id="s-t">Typing</h2>
      <div class="rows"><div class="row between"><div class="grow" id="kb-l"><p>Mimi's keyboard</p><p class="small muted">Romaji keys that turn into kana, with suggestions. Switch it off to type with your iPhone's keyboard.</p></div><button type="button" class="switch" role="switch" aria-checked={on} aria-labelledby="kb-l" onClick={() => void app.actions.saveSettings({ keys: !on })} /></div></div>
    </section>
  );
}
function SoundSheet({ app, onClose }: { app: App; onClose(): void }) {
  const s = useSoundCheck();
  return (
    <Sheet title="Check the sound" onClose={onClose}>
      <p class="muted">Press Play. You should hear a short greeting.</p>
      {s.body}
      <div class="stack g3">
        <Button disabled={!s.played} onClick={() => { void app.actions.saveSettings({ audioChecked: true }); onClose(); }}>I heard it</Button>
        <Button variant="quiet" block onClick={s.showHelp}>I can't hear anything</Button>
      </div>
    </Sheet>
  );
}

function Reports({ app }: { app: App }) {
  const once = useOnce();
  const open = app.progress.issues.filter((i) => !i.resolved).sort((a, b) => b.at.localeCompare(a.at));
  return (
    <section class="sect" aria-labelledby="s-r">
      <h2 class="sect-h" id="s-r">Reported items</h2>
      {open.length === 0
        ? <p class="muted measure">Nothing reported. When something looks wrong during a session, use “This looks wrong”. The card pauses and your note appears here.</p>
        : <ul class="rows">{open.map((i) => (
            <li key={i.id} class="row top between">
              <div class="grow"><p class="h3" lang={/[\u3040-\u30ff\u3400-\u9fff]/.test(i.label) ? "ja" : undefined}>{i.label}</p><p class="small muted" style={{ overflowWrap: "anywhere" }}>{i.note || "No note"}</p><p class="cap faint">{stamp(i.at)}{i.cardId ? ". Card paused." : ""}</p></div>
              <Button variant="quiet" small class="edge" aria-label={`${i.cardId ? "Use again" : "Close report"}: ${i.label}`} onClick={() => once(() => app.actions.resolveIssue(i.id))}>{i.cardId ? "Use again" : "Close"}</Button>
            </li>))}</ul>}
      {open.length > 0 && <p class="small muted">“Use again” brings the card back with the schedule it had.</p>}
    </section>
  );
}
function Recordings() {
  return (
    <section class="sect" aria-labelledby="s-m">
      <h2 class="sect-h" id="s-m">Your recordings</h2>
      <p class="muted measure">When you shadow a line, your recording stays in this iPhone's memory so you can compare it with the model. It is deleted when you move on. Recordings are never saved to a backup and never uploaded.</p>
    </section>
  );
}
function Credits({ app }: { app: App }) {
  const voice = app.course.credits.filter((c) => /voicevox/i.test(c.name)), rest = app.course.credits.filter((c) => !/voicevox/i.test(c.name));
  return (
    <section class="sect" aria-labelledby="s-c">
      <h2 class="sect-h" id="s-c">Credits and licences</h2>
      {voice.map((c) => <div key={c.name} class="lead-credit"><p class="cap muted">Voices</p><p class="lead"><b>{c.name}</b></p><p class="small muted">{c.use}</p><p class="small">{c.licence}</p><CreditLink url={c.url} name={c.name} /></div>)}
      <ul class="rows">{rest.map((c) => <li key={c.name + c.use} class="credit"><p class="h3">{c.name}</p><p class="small muted">{c.use}</p><p class="small">{c.licence}</p><CreditLink url={c.url} name={c.name} /></li>)}</ul>
    </section>
  );
}
const CreditLink = ({ url, name }: { url: string; name: string }) => (/^https:\/\//.test(url) ? <a class="link small" href={url} target="_blank" rel="noopener noreferrer" aria-label={`${name}, website`}>{new URL(url).host.replace(/^www\./, "")}</a> : null);

function About({ app }: { app: App }) {
  const c = app.course;
  return (
    <section class="sect" aria-labelledby="s-a">
      <h2 class="sect-h" id="s-a">About Mimi</h2>
      <div class="rows">
        <div class="kv"><span>App version</span><span class="num">{app.offline.version || "Not known yet"}</span></div>
        <div class="kv"><span>Content version</span><span class="num">{c.contentVersion}</span></div>
        <div class="kv"><span>Course</span><span>{plural(c.entries.length, "word")}, {plural(c.dialogues.length, "dialogue")}</span></div>
      </div>
      <p class="small muted measure">No account, no tracking and no network use during study.</p>
    </section>
  );
}
