/**
 * Runs the production build in Chrome under a sub-path, as GitHub Pages would.
 * The app has no test switch: the scripts define `navigator.standalone` before the page loads, which is what iOS does.
 */
import { createReadStream, existsSync, mkdirSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";

export const ROOT = new URL("../../", import.meta.url).pathname;
export const DIST = process.env.E2E_DIST ?? join(ROOT, "dist");
/** E2E_SHOTS=/tmp/x keeps the pictures of a trial run away from the ones in the repository. */
export const SHOTS = process.env.E2E_SHOTS ?? join(ROOT, "evidence/screens/e2e");
export const BASE = "/mimi/";
/** The browser context uses the same zone, so study days agree on both sides. */
process.env.TZ = "Asia/Hong_Kong";
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".mp3": "audio/mpeg" };

/* ───────── Server ───────── */
export type Site = { url: string; stop(): Promise<void>; requests: string[] };
export async function serve(dir = DIST): Promise<Site> {
  if (!existsSync(join(dir, "index.html"))) throw new Error(`No build in ${dir}. Run npm run build first.`);
  const requests: string[] = [];
  const server: Server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url!, "http://x").pathname);
    requests.push(path);
    const rel = path.startsWith(BASE) ? normalize(path.slice(BASE.length) || "index.html") : "";
    const file = join(dir, rel);
    if (!rel || rel.startsWith("..") || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end("Not found"); return; }
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "max-age=600", "content-length": statSync(file).size });
    createReadStream(file).pipe(res);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  let live = true;
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}${BASE}`, requests, stop: async () => { if (!live) return; live = false; server.closeAllConnections(); await new Promise((r) => server.close(r)); } };
}

/* ───────── Browser ───────── */
export type Rig = { site: Site; page: Page; context: BrowserContext; browser: Browser; errors: string[]; shot(name: string): Promise<void>; /** A fresh page on the same storage, as if the app was force-closed and reopened. */ reopen(): Promise<Page> };

export async function close(r: Rig) { await r.browser.close(); await r.site.stop(); }
/** Accessibility findings join the page errors, so one run reports all of them. Every script ends by checking that the list is empty. */
const log = new WeakMap<BrowserContext, string[]>();
/** Call from a script's catch: keeps what was on screen when it failed. */
export async function failure(r: Rig, e: unknown): Promise<never> {
  const path = join(tmpdir(), `mimi-e2e-failed-${(r as Rig & { name: string }).name}.png`);
  const text = await r.page.locator("body").innerText({ timeout: 1000 }).catch(() => "");
  await r.page.screenshot({ path, timeout: 3000 }).catch(() => {});
  throw new Error(`${e instanceof Error ? e.message : e}\n  on screen: ${text.replace(/\s+/g, " ").slice(0, 300)}\n  picture: ${path}\n  page errors: ${r.errors.join(" | ") || "none"}`, { cause: e });
}
export type Options = { standalone?: boolean; /** Local start time. Installs a clock that runs normally and can be moved. */ at?: string; storage?: Rig };
export const START = "2027-01-11T20:00:00";

export async function rig(name: string, o: Options = {}): Promise<Rig> {
  mkdirSync(SHOTS, { recursive: true });
  // E2E_SIZE=375x667 runs the same scripts on another screen size. Pictures of it get the size in their name.
  const [width, height] = (process.env.E2E_SIZE ?? "390x844").split("x").map(Number), size = process.env.E2E_SIZE ? `-${process.env.E2E_SIZE}` : "";
  const site = await serve();
  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--mute-audio"] });
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ["microphone"], timezoneId: "Asia/Hong_Kong", locale: "en-GB",
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1",
  });
  await context.addInitScript("globalThis.__name = (f) => f"); // tsx wraps functions that are sent to the page
  if (o.standalone !== false) await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { get: () => true }));
  if (o.at !== undefined || o.standalone !== false) await context.clock.install({ time: new Date(`${o.at ?? START}+08:00`) });
  const errors: string[] = [];
  log.set(context, errors);
  const watch = (p: Page) => {
    p.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    p.on("console", (m) => { if (m.type() === "error" && !/ERR_CONNECTION_REFUSED|ERR_FAILED|Failed to load resource/.test(m.text())) errors.push(`console: ${m.text()}`); });
    p.setDefaultTimeout(8000);
  };
  const r: Rig = {
    site, browser, context, errors, page: await context.newPage(),
    shot: async (s) => { await r.page.screenshot({ path: join(SHOTS, `${name}-${s}${size}.png`) }); },
    reopen: async () => { await r.page.close(); r.page = await context.newPage(); watch(r.page); await r.page.goto(site.url); return r.page; },
  };
  watch(r.page);
  Object.assign(r, { name });
  return r;
}

/* ───────── Checks ───────── */
export function ok(cond: unknown, message: string): asserts cond { if (!cond) throw new Error(message); }
export function equal(a: unknown, b: unknown, message: string) { const [x, y] = [JSON.stringify(a), JSON.stringify(b)]; if (x !== y) throw new Error(`${message}\n  got      ${x}\n  expected ${y}`); }

const HAN = /\p{Script=Han}/u, JA = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
/** Everything a learner, VoiceOver or a curious tap could find: text, attributes, title, form values and the accessibility tree. */
export async function everythingOnPage(page: Page): Promise<string> {
  const dom = await page.evaluate(() => {
    const out = [document.title];
    const walk = (n: Node) => {
      if (n instanceof Element) {
        if (["SCRIPT", "STYLE"].includes(n.tagName)) return;
        for (const a of n.attributes) out.push(`${a.name}=${a.value}`);
        if (n instanceof HTMLInputElement || n instanceof HTMLTextAreaElement) out.push(n.value);
        if (n.shadowRoot) walk(n.shadowRoot);
      } else if (n.nodeType !== Node.ELEMENT_NODE) out.push(n.textContent ?? "");
      n.childNodes.forEach(walk);
    };
    walk(document.documentElement);
    const media = navigator.mediaSession?.metadata; if (media) out.push(media.title, media.artist, media.album);
    return out.join("\n");
  });
  return `${dom}\n${await page.locator("body").ariaSnapshot()}`;
}
export async function noKanji(page: Page, where: string) { const t = await everythingOnPage(page); ok(!HAN.test(t), `Kanji before the answer in ${where}: ${t.match(new RegExp(`.{0,30}${HAN.source}.{0,30}`, "u"))?.[0]}`); }
/** Stricter: no Japanese of any kind and none of the given English answers. */
export async function noAnswer(page: Page, where: string, answers: string[] = []) {
  const t = await everythingOnPage(page);
  ok(!JA.test(t), `Japanese text before the answer in ${where}: ${t.match(new RegExp(`.{0,30}${JA.source}.{0,30}`, "u"))?.[0]}`);
  for (const a of answers) ok(!new RegExp(`(?<![a-z])${a.replace(/[^\w\s]/g, "\\$&")}(?![a-z])`, "i").test(t), `The answer “${a}” is on the page in ${where}`);
}

/** Names, target size, focus order and page structure for whatever is on screen. */
export async function accessible(page: Page, where: string): Promise<void> {
  const problems = await page.evaluate(() => {
    const out: string[] = [];
    const seen = (e: Element) => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width > 0 && b.height > 0 && s.visibility !== "hidden"; };
    const scope = document.querySelector('[role="dialog"]') ?? document.body;
    const all = [...scope.querySelectorAll<HTMLElement>("button,a[href],input,textarea,select,[role=button]")].filter((e) => seen(e) && !e.closest("[aria-hidden=true]"));
    const text = (id: string) => id.split(/\s+/).map((x) => document.getElementById(x)?.textContent ?? "").join(" ");
    for (const e of all) {
      const label = e.getAttribute("aria-label") || (e.getAttribute("aria-labelledby") && text(e.getAttribute("aria-labelledby")!)) || (e as HTMLInputElement).labels?.[0]?.textContent || e.textContent || "";
      const id = `<${e.tagName.toLowerCase()} class="${e.className}"> “${label.trim().slice(0, 40)}”`;
      if (!label.trim()) out.push(`no name: ${id}`);
      // A word inside running text is exempt, as in WCAG 2.5.8; so is a control wrapped by a larger label.
      const b = (e.closest("label") ?? e).getBoundingClientRect();
      // Letter keys are as wide as the phone's own: ten have to fit in a row.
      if (e.matches(".key") ? b.width < 32 || b.height < 43.5 : !e.matches(".tok, .word") && (b.width < 43.5 || b.height < 43.5)) out.push(`target ${Math.round(b.width)}×${Math.round(b.height)}: ${id}`);
      if (e.tabIndex > 0) out.push(`positive tabindex: ${id}`);
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`scrolls sideways: ${document.documentElement.scrollWidth} > ${innerWidth}`);
    if (!document.querySelector("main") && !document.querySelector('[role="dialog"]')) out.push("no main landmark");
    if (!document.querySelector("h1,h2")) out.push("no heading");
    for (const i of document.querySelectorAll("img:not([alt])")) out.push(`image without alt: ${i.outerHTML.slice(0, 60)}`);
    return out;
  });
  log.get(page.context())!.push(...problems.map((x) => `${where}: ${x}`));
}
/** Tab reaches every control, in reading order for controls that are not pinned to the frame. */
export async function focusOrder(page: Page, where: string): Promise<void> {
  const total = await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur?.(); getSelection()?.removeAllRanges(); return document.querySelectorAll("button:not([disabled]),a[href],input:not([tabindex='-1']),textarea").length; });
  const order: number[] = [];
  await page.evaluate(() => { document.body.tabIndex = -1; document.body.focus(); document.body.removeAttribute("tabindex"); });
  for (let i = 0; i < total; i++) {
    await page.keyboard.press("Tab");
    order.push(await page.evaluate(() => [...document.querySelectorAll("button:not([disabled]),a[href],input:not([tabindex='-1']),textarea")].indexOf(document.activeElement!)));
  }
  if (new Set(order.filter((x) => x >= 0)).size !== total) log.get(page.context())!.push(`${where}: Tab reaches ${new Set(order.filter((x) => x >= 0)).size} of ${total} controls`);
}

/* ───────── Stored data, read straight from IndexedDB ───────── */
export type Disk = { cards: any[]; reviews: any[]; trials: any[]; sessions: any[]; assessments: any[]; issues: any[]; meta: Record<string, any> };
export const disk = (page: Page): Promise<Disk | null> => page.evaluate(async () => {
  const dbs = await indexedDB.databases();
  if (!dbs.some((d) => d.name === "mimi")) return null;
  const db = await new Promise<IDBDatabase>((r, j) => { const q = indexedDB.open("mimi"); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
  const get = <T,>(q: IDBRequest<T>) => new Promise<T>((r, j) => { q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
  const out: Record<string, unknown> = {};
  const tx = db.transaction([...db.objectStoreNames]);
  for (const n of db.objectStoreNames) {
    const s = tx.objectStore(n);
    if (n === "meta") { const [k, v] = await Promise.all([get(s.getAllKeys()), get(s.getAll())]); out.meta = Object.fromEntries(k.map((x, i) => [String(x), v[i]])); }
    else out[n] = await get(s.getAll());
  }
  db.close();
  return out as never;
});
/** Writes rows before a scenario starts, for example a finished baseline. Test data only ever enters through the database, never through the app. */
export const seed = (page: Page, rows: Partial<Disk>) => page.evaluate(async (data) => {
  const db = await new Promise<IDBDatabase>((r, j) => { const q = indexedDB.open("mimi"); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
  const tx = db.transaction([...db.objectStoreNames], "readwrite");
  for (const [n, v] of Object.entries(data)) if (n === "meta") for (const [k, x] of Object.entries(v as object)) tx.objectStore("meta").put(x, k); else for (const row of v as unknown[]) tx.objectStore(n).put(row);
  await new Promise<void>((r, j) => { tx.oncomplete = () => r(); tx.onerror = () => j(tx.error); });
  db.close();
}, rows as never);
