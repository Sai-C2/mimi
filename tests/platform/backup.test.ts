import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backupName, checksum, findProblem, makeBackup, progressOf, readBackup, shareBackup } from "../../src/platform/backup.ts";
import { openStore } from "../../src/platform/db.ts";
import type { Backup } from "../../src/types.ts";
import { fullProgress } from "./fixtures.ts";

const AT = "2026-12-22T10:30:00.000Z";
const made = () => makeBackup(fullProgress(), "c1", AT);
/** Edits a backup and signs it again, so only the content check can catch the problem. */
const resigned = async (edit: (b: Backup) => void) => { const b = await made(); edit(b); b.sha256 = await checksum(b); return JSON.stringify(b); };
beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("backup", () => {
  it("export, wipe, restore gives identical cards, reviews, due dates and everything else", async () => {
    const first = await openStore("bk-a"), { active, settings, ...put } = fullProgress();
    await first.commit({ put, active, settings });
    const before = await first.load();
    const file = JSON.stringify(await makeBackup(before, "c1", AT));
    first.close();

    const wiped = await openStore("bk-b");
    const r = await readBackup(file);
    if (!r.ok) throw new Error(r.message);
    await wiped.replaceAll(progressOf(r.backup));
    const after = await wiped.load();
    expect(after).toEqual(before);
    expect(after).toEqual(fullProgress());
    expect(after.cards.map((c) => [c.id, c.dueDay, c.fsrs?.due])).toEqual(before.cards.map((c) => [c.id, c.dueDay, c.fsrs?.due]));
    // A second export of the restored data is the same file, byte for byte.
    expect(JSON.stringify(await makeBackup(after, "c1", AT))).toBe(file);
    wiped.close();
  });

  it("has a checksum that covers every field and ignores key order", async () => {
    const b = await made();
    expect(b.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(await checksum(Object.fromEntries(Object.entries(b).reverse()))).toBe(b.sha256);
    for (const k of Object.keys(b)) if (k !== "sha256") expect(await checksum({ ...b, [k]: "changed" }), k).not.toBe(b.sha256);
  });

  it("says a file is not a Mimi backup", async () => {
    for (const f of ["", "hello", "[]", "null", "{}", '{"app":"other"}', '{"cards":[]}']) expect(await readBackup(f), f).toEqual({ ok: false, message: "This file is not a Mimi backup. Nothing was changed." });
  });

  it("says a file is damaged", async () => {
    const good = JSON.stringify(await made());
    const files = {
      cut: good.slice(0, good.length / 2), edited: good.replace('"grade":"good"', '"grade":"again"'), date: good.replace("2026-12-24", "2026-12-25"),
      "no checksum": JSON.stringify({ ...(await made()), sha256: undefined }), "no version": good.replace('"schemaVersion":1', '"schemaVersion":"x"'),
    };
    for (const [what, f] of Object.entries(files)) {
      const r = await readBackup(f);
      expect(r.ok, what).toBe(false);
      expect(!r.ok && r.message, what).toMatch(/damaged or incomplete/);
    }
  });

  it("checks the content even when the checksum matches", async () => {
    const edits: Record<string, (b: Backup) => void> = {
      "missing store": (b) => { delete (b as Partial<Backup>).assessments; }, "missing active": (b) => { delete (b as Partial<Backup>).active; },
      "bad grade": (b) => { (b.reviews[0] as { grade: string }).grade = "easy"; }, "bad due date": (b) => { b.cards[0].dueDay = "soon"; },
      "repeated review": (b) => { b.reviews.push(b.reviews[0]); }, "bad settings": (b) => { (b.settings as { onboarded: unknown }).onboarded = "yes"; },
      "bad effects switch": (b) => { (b.settings as { effects: unknown }).effects = "off"; },
      "bad keyboard switch": (b) => { (b.settings as { keys: unknown }).keys = "phone"; },
      "bad fsrs": (b) => { (b.cards[0].fsrs as { stability: unknown }).stability = null; }, "bad active": (b) => { b.active!.reviewPos = -1; },
    };
    for (const [what, edit] of Object.entries(edits)) expect((await readBackup(await resigned(edit))).ok, what).toBe(false);
    expect((await readBackup(await resigned(() => {}))).ok).toBe(true);
  });

  it("keeps the sound effects switch, and accepts a backup from before it existed", async () => {
    const r = await readBackup(await resigned((b) => { (b.settings as { effects?: boolean }).effects = false; }));
    expect(r.ok && progressOf(r.backup).settings.effects).toBe(false);
    const old = await readBackup(await resigned((b) => { delete (b.settings as { effects?: boolean }).effects; }));
    expect(old.ok && progressOf(old.backup).settings.effects).toBeUndefined();
  });

  it("accepts a brand new learner, and a file with a byte order mark", async () => {
    const s = await openStore("bk-new"), p = await s.load();
    s.close();
    expect(findProblem(p as never)).toBeNull();
    expect((await readBackup(`\uFEFF${JSON.stringify(await makeBackup(p, "", AT))}`)).ok).toBe(true);
  });

  it("says a backup is from a newer version, whatever else it holds", async () => {
    const r = await readBackup('{"app":"jp","schemaVersion":2,"somethingNew":true}');
    expect(!r.ok && r.message).toMatch(/newer version/);
  });

  it("moves an older backup to the current schema", async () => {
    const { issues: _i, schemaVersion: _v, sha256: _s, ...rest } = await made();
    const old = { ...rest, schemaVersion: 0 }, file = JSON.stringify({ ...old, sha256: await checksum(old) });
    const r = await readBackup(file, { version: 1, migrations: { 0: (o) => ({ ...o, issues: [] }) } });
    if (!r.ok) throw new Error(r.message);
    expect(progressOf(r.backup)).toEqual({ ...fullProgress(), issues: [] });
    expect(r.backup.schemaVersion).toBe(1);
    expect(r.backup.sha256).toBe(await checksum(r.backup));
    expect(await readBackup(file)).toMatchObject({ ok: false, message: expect.stringMatching(/older version/) });
  });
});

describe("shareBackup", () => {
  const nav = (share: () => Promise<void>, can = true) => vi.stubGlobal("navigator", { canShare: () => can, share });
  const page = () => {
    const a = { href: "", download: "", hidden: false, click: vi.fn(), remove() {} };
    vi.stubGlobal("document", { createElement: () => a, body: { append() {} } });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
    return a;
  };
  it("shares one file and nothing else", async () => {
    const share = vi.fn(async (_d?: unknown) => {}), b = await made();
    nav(share);
    expect(await shareBackup(b)).toEqual({ ok: true, message: expect.stringMatching(/handed over.*check/) });
    const data = share.mock.calls[0][0] as { files: File[] };
    expect(Object.keys(data)).toEqual(["files"]);
    expect(data.files[0].name).toBe("mimi-backup-2026-12-22-1030.json");
    expect(await data.files[0].text()).toBe(JSON.stringify(b));
  });
  it("does not claim success when the sheet is closed", async () => {
    nav(async () => { throw new DOMException("x", "AbortError"); });
    expect((await shareBackup(await made())).ok).toBe(false);
  });
  it("asks to try again when the share sheet does not open, and downloads nothing", async () => {
    const a = page();
    nav(async () => { throw new DOMException("x", "NotAllowedError"); });
    expect(await shareBackup(await made())).toEqual({ ok: false, message: expect.stringMatching(/not saved\. Try again/) });
    expect(a.click).not.toHaveBeenCalled();
  });
  it("downloads where files cannot be shared", async () => {
    const a = page(), b = await made(), share = vi.fn(async () => {});
    nav(share, false);
    expect(await shareBackup(b)).toEqual({ ok: true, unsure: true, message: expect.stringMatching(/has started.*check/) });
    expect(share).not.toHaveBeenCalled();
    expect(a.click).toHaveBeenCalledOnce();
    expect(a.download).toBe(backupName(b));
  });
});
