import { useEffect, useState } from "preact/hooks";
import type { App, OfflineState } from "../../app/contract.ts";
import { requestPersist } from "../../platform/env.ts";
import { Icon, Mark } from "../../ui/icons.tsx";
import { Button, Meter, Screen, useOnce } from "../../ui/ui.tsx";
import { mb } from "../today/shared.tsx";
import { SoundCheckActions, useSoundCheck } from "./SoundCheck.tsx";
import "../../styles/screens.css";

type StepId = "download" | "sound" | "keep";
const STEPS: StepId[] = ["download", "sound", "keep"];

/** Standalone first launch: offline download, sound check, storage request. The microphone is not mentioned here. */
export function WelcomeScreen({ app, start }: { app: App; /** dev gallery only */ start?: StepId }) {
  const [step, setStep] = useState<StepId>(start ?? "download");
  const head = <div class="row between"><div class="brand"><Mark size={30} /><span>Mimi</span></div><div class="pips" role="img" aria-label={`Step ${STEPS.indexOf(step) + 1} of 3`}>{STEPS.map((s) => <i key={s} data-on={STEPS.indexOf(s) <= STEPS.indexOf(step) ? "" : undefined} />)}</div></div>;
  if (step === "download") return <Download app={app} head={head} next={() => setStep("sound")} />;
  if (step === "sound") return <Sound head={head} next={() => { void app.actions.saveSettings({ audioChecked: true }); setStep("keep"); }} />;
  return <Keep app={app} head={head} />;
}
type Head = ReturnType<typeof WelcomeScreen>;

const STALL_MS = 30_000;
/** True once no file has arrived for 30 seconds, although nothing has failed yet. */
function useStall(o: OfflineState) {
  const waiting = o.status === "downloading" || o.status === "starting";
  const [stalled, set] = useState(false), [tries, setTries] = useState(0);
  useEffect(() => {
    set(false);
    if (!waiting) return;
    const t = setTimeout(() => set(true), STALL_MS);
    return () => clearTimeout(t);
  }, [waiting, o.done, tries]);
  return { stalled, restart: () => setTries((n) => n + 1) };
}

function Download({ app, head, next }: { app: App; head: Head; next(): void }) {
  const o = app.offline;
  const ready = o.status === "ready", { stalled, restart } = useStall(o), stuck = o.status === "error" || stalled;
  const part = o.bytesTotal ? o.bytesDone / o.bytesTotal : o.total ? o.done / o.total : 0;
  return (
    <Screen footer={<>
      {stuck && <Button icon="replay" onClick={() => { restart(); app.actions.retryOffline(); }}>Try the download again</Button>}
      <Button variant={stuck ? "secondary" : "primary"} block disabled={!ready} onClick={next}>{ready ? "Continue to the sound check" : "Continue when it's ready"}</Button>
    </>}>
      {head}
      <div class="page-title"><h1 class="h1">Hear Japanese before you read it</h1><p class="muted measure">Mimi trains your ear first. Kanji stays hidden until you have listened, so it can't do the work for you.</p></div>
      <section class="sect" aria-labelledby="dl">
        <h2 class="h3" id="dl">{ready ? "Ready for offline use" : o.status === "error" ? "The download stopped" : o.status === "unsupported" ? "Offline use isn't available" : stalled ? "The download is waiting" : "Getting ready for offline use"}</h2>
        {o.status === "error" ? <div class="note warn" role="alert"><p>{o.error ?? "The connection was lost."}</p><p class="small muted">What has already arrived is kept. The download carries on from there.</p></div>
          : o.status === "unsupported" ? <div class="note warn" role="alert"><p>This browser can't store the course. Open Mimi from the Home Screen icon and check that iPhone isn't in Lockdown Mode.</p></div>
          : <div><span class="big-num">{Math.floor(part * 100)}<small>%</small></span></div>}
        {o.status !== "unsupported" && <Meter value={ready ? 1 : part} label="Offline download" />}
        {!ready && o.status !== "error" && o.status !== "unsupported" && (stalled || o.error) && <div class="note" role="status">{o.error && <p class="small">{o.error}</p>}{stalled && <p class="small">Nothing has arrived for 30 seconds. Check your connection, then try again. What has already arrived is kept.</p>}</div>}
        {o.status !== "unsupported" && <p class="small muted num" aria-live="off">{o.total ? `${o.done} of ${o.total} files` : "Counting files"}{o.bytesTotal ? ` · ${mb(o.bytesDone)} of ${mb(o.bytesTotal)} MB` : ""}</p>}
      </section>
      <p class="small muted measure">{ready ? "All the audio is stored on this iPhone. You can study without a connection." : "Mimi stores all the audio on this iPhone. When you see “Ready for offline use”, you can study without a connection."}{!ready && " Until then, keep Mimi open and use Wi-Fi if you can."}</p>
    </Screen>
  );
}
function Sound({ head, next }: { head: Head; next(): void }) {
  const s = useSoundCheck();
  return (
    <Screen footer={<SoundCheckActions s={s} onHeard={next} />}>
      {head}
      <div class="page-title"><h1 class="h1">Check the sound</h1><p class="muted measure">Press Play. You should hear a short Japanese greeting. Headphones make small differences easier to hear.</p></div>
      {s.body}
    </Screen>
  );
}
function Keep({ app, head }: { app: App; head: Head }) {
  const once = useOnce();
  const [error, setError] = useState(false);
  const done = () => once(async () => {
    setError(false);
    const persisted = await requestPersist().catch(() => null);
    try { await app.actions.saveSettings({ persisted, onboarded: true, audioChecked: true, installedAt: app.progress.settings.installedAt ?? new Date().toISOString() }); }
    catch { setError(true); }
  });
  return (
    <Screen footer={<><p class="small rust" role="alert">{error ? "That could not be saved. Check that iPhone has free storage, then try again." : ""}</p><Button onClick={done}>Continue to the baseline</Button></>}>
      {head}
      <div class="page-title"><h1 class="h1">Your progress stays on this iPhone</h1><p class="muted measure">There is no account and nothing is uploaded.</p></div>
      <ul class="ticks">
        <li><Icon name="check" /><p>When you continue, Mimi asks iPhone to keep its data. iPhone may still clear it if storage runs very low.</p></li>
        <li><Icon name="share" /><p>Save a backup file to Files or iCloud Drive every week. Mimi reminds you.</p></li>
        <li><Icon name="warn" /><p>Deleting the Home Screen icon deletes your progress too. Back up first.</p></li>
      </ul>
      <div class="sect"><h2 class="h3">Next: the baseline</h2><p class="muted measure">Before session 1 you find your starting point: three listening tests in the app, and one official sample test on paper. You can stop at any point and pick up where you left off.</p></div>
    </Screen>
  );
}
