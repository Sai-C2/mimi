/**
 * Renders the Mimi icon with Chrome. Run: npm run icons
 * The two arcs are the `Mark` from src/ui/icons.tsx, read from that file so the icon and the app never drift apart.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const PINE = "#14594B", PAPER = "#F8F7F3";
const out = new URL("../../public/icons/", import.meta.url);
const mark = readFileSync(new URL("../../src/ui/icons.tsx", import.meta.url), "utf8").match(/export function Mark[\s\S]*$/)![0];
const arcs = [...mark.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
if (arcs.length !== 2) throw new Error("Expected two arcs in Mark");
/** Ink box of the mark in its 48-unit grid, stroke included, and the optical nudge: arcs that open to the left look heavy on the right. */
const BOX = { x0: 14.5, x1: 34.3, y0: 6, y1: 38 }, NUDGE = -0.4;
const cx = (BOX.x0 + BOX.x1) / 2 + NUDGE, cy = (BOX.y0 + BOX.y1) / 2;

/** `height` is the share of the canvas the mark fills. `radius` rounds the plate for favicons only; iOS and Android apply their own mask. */
const svg = (height: number, radius = 0) => {
  const s = (512 * height) / (BOX.y1 - BOX.y0);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${radius}" fill="${PINE}"/><g transform="translate(256 256) scale(${s.toFixed(3)}) translate(${-cx.toFixed(2)} ${-cy})" fill="none" stroke="${PAPER}" stroke-width="5" stroke-linecap="round">${arcs.map((d) => `<path d="${d}"/>`).join("")}</g></svg>\n`;
};

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const page = await browser.newPage();
const png = async (name: string, size: number, art: string) => {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${art}`);
  await page.screenshot({ path: new URL(name, out).pathname });
};
writeFileSync(new URL("icon.svg", out), svg(0.6, 112));
await png("apple-touch-icon.png", 180, svg(0.6));
await png("icon-192.png", 192, svg(0.6));
await png("icon-512.png", 512, svg(0.6));
await png("icon-maskable-512.png", 512, svg(0.46));
// A contact sheet at real sizes, for looking at. Not shipped.
if (process.argv[2]) {
  await page.setViewportSize({ width: 620, height: 230 });
  const at = (px: number) => `<div style="width:${px}px;height:${px}px;border-radius:${px * 0.225}px;overflow:hidden">${svg(0.6)}</div>`;
  await page.setContent(`<style>*{margin:0}body{background:#cfd6d8;display:flex;gap:24px;align-items:center;padding:24px}svg{display:block}</style>${[180, 120, 60, 40, 29, 16].map(at).join("")}`);
  await page.screenshot({ path: process.argv[2] });
}
await browser.close();
