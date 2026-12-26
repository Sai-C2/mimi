/** Export from Settings, restore into an empty install, and compare everything that is stored. A damaged file changes nothing. */
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadCourse, played } from "./progress.ts";
import { openWith, press, stored } from "./learner.ts";
import { accessible, close, equal, failure, focusOrder, ok } from "./harness.ts";

const DAYS = ["2027-01-11T20:00:00", "2027-01-12T21:00:00", "2027-01-13T07:00:00", "2027-01-14T20:00:00"];
export default async function backup() {
  const course = loadCourse(), full = await played(course, DAYS, { grade: (id) => (Number(id.replace(/\D/g, "")) % 3 ? "good" : "again") });
  const r = await openWith("backup", full, { at: "2027-01-15T20:00:00" });
  try {
    // Chrome on Linux has no share sheet, so the app falls back to a download.
    await r.page.getByRole("button", { name: "Progress" }).click(); await r.page.getByRole("heading", { level: 1 }).waitFor(); await accessible(r.page, "progress"); await r.shot("progress");
    await r.page.getByRole("button", { name: "Settings" }).click(); await r.page.getByRole("heading", { level: 1 }).waitFor(); await accessible(r.page, "settings"); await focusOrder(r.page, "settings"); await r.shot("settings");
    const download = r.page.waitForEvent("download");
    await press(r.page, /(save|export|make).*backup|back up/i);
    const file = join(mkdtempSync(join(tmpdir(), "mimi-")), "backup.json"); await (await download).saveAs(file);
    const text = readFileSync(file, "utf8"), before = await stored(r.page);
    equal(JSON.parse(text).cards.length, before.cards.length, "The file holds every card");

    const empty = await openWith("backup-restore", { ...(await played(course, [])) }, { at: "2027-01-15T20:30:00" });
    try {
      await empty.page.getByRole("button", { name: "Settings" }).click();
      const broken = join(tmpdir(), `mimi-broken-${process.pid}.json`); writeFileSync(broken, text.replace('"good"', '"again"'));
      const pick = async (f: string) => { await empty.page.locator('input[type="file"]').first().setInputFiles(f); };
      await pick(broken); await empty.page.getByText(/changed|damaged|checksum|not complete/i).first().waitFor(); await empty.shot("refused");
      equal((await stored(empty.page)).cards.length, 0, "A damaged file changes nothing");
      const x = empty.page.getByRole("dialog").getByRole("button", { name: /close/i }); if (await x.count()) await x.click();
      await pick(file); await empty.page.getByRole("button", { name: /replace|restore/i }).last().waitFor(); await empty.page.waitForTimeout(300); await accessible(empty.page, "restore preview"); await empty.shot("preview");
      await empty.page.getByRole("button", { name: /replace|restore/i }).last().click();
      for (let i = 0; i < 40 && (await stored(empty.page)).cards.length === 0; i++) {
        const again = empty.page.getByRole("dialog").getByRole("button", { name: /replace|restore/i }); if (await again.count()) await again.last().click().catch(() => {});
        await empty.page.waitForTimeout(100);
      }
      const after = await stored(empty.page);
      for (const k of ["cards", "reviews", "trials", "sessions", "assessments", "issues"] as const) equal(after[k], before[k], `${k} are identical after the restore`);
      ok(after.cards.some((c) => c.dueDay), "Due dates came along");
      await empty.reopen(); await empty.page.getByRole("heading", { name: "Session 5" }).waitFor(); await empty.shot("restored");
      equal(empty.errors, [], "Page errors and accessibility findings");
    } catch (e) { await failure(empty, e); } finally { await close(empty); }
    equal(r.errors, [], "Page errors and accessibility findings");
  } catch (e) { await failure(r, e); } finally { await close(r); }
}
