import type { Route } from "../app/contract.ts";
import { Icon, type IconName } from "./icons.tsx";

const TABS: { route: Route; label: string; icon: IconName }[] = [
  { route: "today", label: "Today", icon: "today" },
  { route: "progress", label: "Progress", icon: "chart" },
  { route: "settings", label: "Settings", icon: "gear" },
];
/** Shown on Today, Progress and Settings only. Those pages reserve the space for it themselves. */
export function TabBar({ route, go }: { route: Route; go(route: Route): void }) {
  return (
    <nav class="tabs" aria-label="Main">
      {TABS.map((t) => <button key={t.route} type="button" aria-current={route === t.route ? "page" : undefined} onClick={() => go(t.route)}><Icon name={t.icon} />{t.label}</button>)}
    </nav>
  );
}
