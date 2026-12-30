/** Settings > Check the sound > Something sounds choppy: twelve numbered sounds play to their end one after another, and nothing about the learner changes. */
import { WAYS } from "../../src/platform/sound-ways.ts";
import { loadCourse, played } from "./progress.ts";
import { openWith, press, stored } from "./learner.ts";
import { accessible, close, equal, failure, ok } from "./harness.ts";

export default async function sounds() {
  const r = await openWith("sounds", await played(loadCourse(), ["2027-01-11T20:00:00"]), { at: "2027-01-12T21:00:00" });
  try {
    const p = r.page, before = JSON.stringify(await stored(p));
    await press(p, "Settings"); await press(p, "Check the sound"); await press(p, "Something sounds choppy");
    const num = (n: number) => p.locator(".twelve .num").nth(n);
    await p.locator(".twelve[aria-busy=false]").waitFor(); equal(await p.locator(".twelve .num").count(), 12, "Twelve numbers"); equal(WAYS.length, 12, "Twelve sounds");
    await accessible(p, "the numbered sounds");
    // Every start and stop of a player. The silent one is the only one that loops.
    await p.evaluate(() => {
      const log: [number, string, boolean, boolean][] = ((window as unknown as { log: unknown }).log = []) as never, m = HTMLMediaElement.prototype;
      for (const what of ["play", "pause"] as const) { const plain = m[what] as () => unknown; (m as unknown as Record<string, unknown>)[what] = function (this: HTMLMediaElement) { if (what === "play" || !this.paused) log.push([performance.now(), what, this.loop, this.duration > 0.15 || Number.isNaN(this.duration)]); return plain.call(this); }; }
    });
    const starts = () => p.evaluate(() => (window as unknown as { log: [number, string, boolean][] }).log.splice(0));
    for (let n = 0; n < 12; n++) { await num(n).click(); await p.locator(`.twelve .num:nth-child(${n + 1})[data-heard=true][data-on=false]`).waitFor({ timeout: 9000 });
      const log = await starts(), word = log.filter(([, what, loop]) => what === "play" && !loop).at(-1)!, [way] = WAYS[n]!, before = log.filter(([t]) => t < word[0] - (way === "first" ? 400 : 50)), base = before.filter(([, , loop]) => loop).at(-1);
      if (["first", "before", "long", "file"].includes(way)) { ok(!before.some(([t]) => word[0] - t < 2500), `Number ${n + 1} starts with the phone's sound off for a while: ${JSON.stringify(log)}`); ok(base?.[1] === "pause", `Number ${n + 1}: the silent player is off`); }
      else ok(!base || (base[1] === "play" && word[0] - base[0] > 2500), `Number ${n + 1} starts with the phone's sound on for a while: ${JSON.stringify(log)}`);
    }
    await r.shot("numbers"); await accessible(p, "the numbered sounds, all played");
    // A second number at once: the first gives way without a complaint.
    await num(0).click(); await num(1).click(); await p.locator(".twelve .num:nth-child(2)[data-on=true]").waitFor(); equal(await p.locator('.twelve [data-on="true"]').count(), 1, "One number plays"); await p.locator('.twelve [data-on="true"]').waitFor({ state: "detached" }); equal(await p.getByRole("alert").count(), 0, "No warning");
    await p.keyboard.press("Escape"); await p.locator(".twelve").waitFor({ state: "detached" });
    equal(JSON.stringify(await stored(p)), before, "Progress is untouched");
    equal(r.errors, [], "Page errors and accessibility findings");
  } catch (e) { await failure(r, e); } finally { await close(r); }
}
