/** A browser tab shows install steps only: no database, no download, no way into study. */
import { accessible, close, disk, equal, failure, focusOrder, ok, rig } from "./harness.ts";

export default async function gate() {
  const r = await rig("gate", { standalone: false });
  try {
    await r.page.goto(r.site.url);
    await r.page.getByRole("heading", { level: 1, name: "Add Mimi to your Home Screen" }).waitFor();
    await r.page.waitForTimeout(400);
    equal(await disk(r.page), null, "A tab must not create the progress database");
    equal(await r.page.evaluate(async () => (await indexedDB.databases()).length), 0, "A tab must not create any database");
    equal(await r.page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0, "A tab must not start the offline download");
    ok(!r.site.requests.some((x) => x.endsWith("course.json") || x.endsWith(".mp3")), "A tab must not fetch lessons");
    equal(await r.page.getByRole("button", { name: /start|session|continue/i }).count(), 0, "No study entry in a tab");
    equal(await r.page.getByRole("navigation").count(), 0, "No tabs in the install page");
    ok(await r.page.evaluate(() => !!document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute("content")?.includes("script-src 'self'")), "The build has a strict CSP");
    const m = await r.page.evaluate(async () => { const l = document.querySelector<HTMLLinkElement>("link[rel=manifest]")!; const j = await (await fetch(l.href)).json(); return { ...j, startAt: new URL(j.start_url, l.href).pathname, scopeAt: new URL(j.scope, l.href).pathname, icons: await Promise.all(j.icons.map(async (i: { src: string }) => (await fetch(new URL(i.src, l.href))).status)) }; });
    equal([m.display, m.name, m.startAt, m.scopeAt, [...new Set(m.icons)]], ["standalone", "Mimi", "/mimi/", "/mimi/", [200]], "Manifest works under a sub-path");
    await accessible(r.page, "install"); await focusOrder(r.page, "install");
    await r.shot("install");
    equal(r.errors, [], "Page errors and accessibility findings");
  } catch (e) { await failure(r, e); } finally { await close(r); }
}
