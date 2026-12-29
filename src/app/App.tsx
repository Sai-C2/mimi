import { Component, type ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { startOffline } from "../platform/offline.ts";
import { keepScreenOn } from "../platform/wakelock.ts";
import { AssessmentScreen } from "../screens/assessment/AssessmentScreen.tsx";
import { InstallScreen } from "../screens/install/InstallScreen.tsx";
import { WelcomeScreen } from "../screens/install/WelcomeScreen.tsx";
import { ProgressScreen } from "../screens/progress/ProgressScreen.tsx";
import { SessionScreen } from "../screens/session/SessionScreen.tsx";
import { SettingsScreen } from "../screens/settings/SettingsScreen.tsx";
import { TodayScreen } from "../screens/today/TodayScreen.tsx";
import { Icon, Mark } from "../ui/icons.tsx";
import { setEffects } from "../ui/feedback.ts";
import { ownKeys } from "../ui/keys.ts";
import { TabBar } from "../ui/TabBar.tsx";
import { Button, IconButton, Screen } from "../ui/ui.tsx";
import type { AppStore, View } from "./store.ts";

/** `store` is null in a browser tab: nothing is opened or stored there. */
export function Root({ store }: { store: AppStore | null }) {
  return <Guard store={store}>{store ? <Main store={store} /> : <InstallScreen />}</Guard>;
}

function Main({ store }: { store: AppStore }) {
  const [view, set] = useState<View>(store.view());
  useEffect(() => {
    const off = store.subscribe(set);
    set(store.view());
    return off;
  }, [store]);
  const effects = view.k !== "ready" || view.app.progress.settings.effects !== false;
  useEffect(() => setEffects(effects), [effects]);
  const keys = view.k !== "ready" || view.app.progress.settings.keys !== false, actions = view.k === "ready" ? view.app.actions : null;
  useEffect(() => ownKeys.load(keys, (on) => void actions?.saveSettings({ keys: on })), [keys, actions]);
  const where = view.k !== "ready" ? view.k : !view.app.progress.settings.onboarded ? "welcome" : view.app.route === "assessment" ? `assessment ${view.app.assessmentId}` : view.app.route;
  const box = useRef<HTMLDivElement>(null);
  useFocusOnChange(box, where);
  const studying = view.k === "ready" && (view.app.route === "session" || view.app.route === "assessment");
  useEffect(() => (studying ? keepScreenOn() : undefined), [studying]);

  if (view.k === "loading") return <Launch />;
  if (view.k === "fatal") return <Fatal title={view.title} message={view.message} retry={() => void store.start()}><Newer /></Fatal>;
  const { app, problem } = view;
  const tabs = where === "today" || where === "progress" || where === "settings";
  return (
    <>
      <div ref={box} key={where}>
        {where === "welcome" ? <WelcomeScreen app={app} />
          : app.route === "session" ? <SessionScreen app={app} />
          : app.route === "assessment" ? <AssessmentScreen app={app} />
          : app.route === "progress" ? <ProgressScreen app={app} />
          : app.route === "settings" ? <SettingsScreen app={app} />
          : <TodayScreen app={app} />}
      </div>
      {tabs && <TabBar route={app.route} go={app.actions.go} />}
      {problem && (
        <div class="problem" role="alert">
          <Icon name="warn" /><p class="small grow">{problem}</p>
          <IconButton icon="close" label="Dismiss" onClick={store.dismissProblem} />
        </div>
      )}
    </>
  );
}

/** After a move to another screen, VoiceOver starts at its heading. The first screen after launch keeps the default. */
function useFocusOnChange(box: { current: HTMLElement | null }, where: string) {
  const last = useRef(where);
  useEffect(() => {
    if (last.current === where) return;
    const first = last.current === "loading";
    last.current = where;
    if (first) return;
    window.scrollTo(0, 0);
    const el = box.current?.querySelector<HTMLElement>("h1, h2, main");
    if (!el || box.current?.contains(document.activeElement)) return;
    if (!el.hasAttribute("tabindex")) el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }, [where]);
}

function Launch() {
  return <main class="launch" aria-busy="true"><Mark size={56} /><p class="small" role="status">Opening Mimi</p><Newer after={4000} /></main>;
}

/**
 * Looks for a newer version while the app itself cannot open. An old version may miss a file that the site no longer has,
 * and then only the newer one helps. Never shown in a browser tab, where nothing is stored.
 */
function Newer({ after = 0 }: { /** Milliseconds to give the normal start first. */ after?: number }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let off = () => {};
    const t = setTimeout(() => { off = startOffline((s) => setReady(s.updateReady)).off; }, after);
    return () => { clearTimeout(t); off(); };
  }, []);
  return <div role="status">{ready && <p class="note good">A new version is ready. Close Mimi and open it again. To close it, swipe up from the bottom of the screen and hold, then swipe Mimi up. Your progress stays.</p>}</div>;
}

function Fatal({ title, message, retry, extra, children }: { title: string; message: string; retry(): void; extra?: ComponentChildren; children?: ComponentChildren }) {
  return (
    <Screen footer={<><Button onClick={retry}>Try again</Button>{extra}</>}>
      <div class="stack g3" role="alert"><h1 class="h1">{title}</h1><p>{message}</p></div>
      {children}
    </Screen>
  );
}

/** A crash in a screen must not cost the learner anything: everything is already on disk, and a backup can still be saved. */
class Guard extends Component<{ store: AppStore | null; children: ComponentChildren }, { failed: boolean; note: string }> {
  state = { failed: false, note: "" };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error("Screen failed", e); }
  render() {
    const { store } = this.props;
    if (!this.state.failed) return <>{this.props.children}</>;
    const save = store?.view().k === "ready" && <Button variant="secondary" block onClick={async () => { const r = await store.actions.exportBackup(); this.setState({ note: r.message }); }}>Save a backup</Button>;
    return <Fatal title="This screen stopped working" message="Your recorded answers are safe on this iPhone." retry={() => location.reload()} extra={<>{save}{this.state.note && <p class="small" role="status">{this.state.note}</p>}</>}>{store && <Newer />}</Fatal>;
  }
}
