import { afterEach, describe, expect, it, vi } from "vitest";
import { keepScreenOn } from "../../src/platform/wakelock.ts";

const settle = () => new Promise((r) => setTimeout(r, 0));
function phone(request?: () => Promise<unknown>) {
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  vi.stubGlobal("document", doc); vi.stubGlobal("navigator", request ? { wakeLock: { request } } : {});
  return { show: (v: "visible" | "hidden") => { doc.visibilityState = v; doc.dispatchEvent(new Event("visibilitychange")); } };
}
const makeLock = () => { const l = { released: false, release: vi.fn(async () => { l.released = true; }) }; return l; };
afterEach(() => vi.unstubAllGlobals());

describe("keepScreenOn", () => {
  it("asks on entry, again when the page comes back, and lets go on leaving", async () => {
    const locks: ReturnType<typeof makeLock>[] = [], request = vi.fn(async () => { const l = makeLock(); locks.push(l); return l; });
    const p = phone(request), off = keepScreenOn();
    await settle(); expect(request).toHaveBeenCalledTimes(1); expect(request).toHaveBeenCalledWith("screen");
    p.show("visible"); await settle(); expect(request).toHaveBeenCalledTimes(1); // still held
    locks[0].released = true; p.show("hidden"); await settle(); expect(request).toHaveBeenCalledTimes(1);
    p.show("visible"); await settle(); expect(request).toHaveBeenCalledTimes(2);
    off(); expect(locks[1].release).toHaveBeenCalledOnce();
    p.show("visible"); await settle(); expect(request).toHaveBeenCalledTimes(2);
  });
  it("releases a lock that arrives after leaving", async () => {
    const l = makeLock(); let give!: (x: unknown) => void;
    phone(() => new Promise((r) => { give = r; }));
    keepScreenOn()(); give(l); await settle();
    expect(l.release).toHaveBeenCalledOnce();
  });
  it("ignores a refusal and tries again later, and a phone without the feature", async () => {
    const request = vi.fn(async () => { throw new DOMException("low power", "NotAllowedError"); }), p = phone(request), off = keepScreenOn();
    await settle(); p.show("visible"); await settle(); expect(request).toHaveBeenCalledTimes(2); off();
    phone(); expect(() => keepScreenOn()()).not.toThrow();
  });
});
