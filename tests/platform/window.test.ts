import { afterEach, expect, it, vi } from "vitest";
import { takeOver } from "../../src/platform/window.ts";

afterEach(() => vi.unstubAllGlobals());
/** One lock that a later request steals, as browsers do it. */
function fakeLocks() {
  let drop: ((e: unknown) => void) | undefined;
  const steal = (_: string, __: object, run: () => Promise<void>) => new Promise<void>((_ok, no) => { drop?.(new DOMException("stolen", "AbortError")); drop = no; void run(); });
  return { request: (name: string, a: object | (() => Promise<void>), run?: () => Promise<void>) => (run ? steal(name, a, run) : (a as () => Promise<void>)()) };
}
it("tells this window when another one takes the lock, and not when it asks again itself", async () => {
  const locks = fakeLocks(), lost = vi.fn(); vi.stubGlobal("navigator", { locks });
  await takeOver(lost); await takeOver(lost); await Promise.resolve();
  expect(lost).not.toHaveBeenCalled();
  void locks.request("mimi-window", {}, async () => {}).catch(() => {}); await new Promise((r) => setTimeout(r, 0));
  expect(lost).toHaveBeenCalledTimes(1);
});
it("does not open when another window took over while it waited for a restore", async () => {
  const locks = fakeLocks(), lost = vi.fn(), opened = vi.fn(); let restored: () => void = () => {};
  const wait = new Promise<void>((ok) => { restored = ok; });
  vi.stubGlobal("navigator", { locks: { request: (name: string, a: object | (() => Promise<void>), run?: () => Promise<void>) => (name === "mimi-restore" ? wait : locks.request(name, a, run)) } });
  void takeOver(lost).then(opened);
  void locks.request("mimi-window", {}, async () => {}).catch(() => {});
  restored(); await new Promise((r) => setTimeout(r, 0));
  expect([lost.mock.calls.length, opened.mock.calls.length]).toEqual([1, 0]);
});
it("opens without locks", async () => { vi.stubGlobal("navigator", {}); await expect(takeOver(() => {})).resolves.toBeUndefined(); });
