import { afterEach, describe, expect, it, vi } from "vitest";
import { isIOS, isStandalone, requestPersist } from "../../src/platform/env.ts";
afterEach(() => vi.unstubAllGlobals());
const as = (nav: object, display = false) => { vi.stubGlobal("navigator", nav); vi.stubGlobal("matchMedia", (q: string) => ({ matches: display && q === "(display-mode: standalone)" })); };

describe("env", () => {
  it("counts only a real Home Screen launch as standalone", () => {
    as({ standalone: true }); expect(isStandalone()).toBe(true);
    as({}, true); expect(isStandalone()).toBe(true);
    as({ standalone: false }); expect(isStandalone()).toBe(false);
    as({}); expect(isStandalone()).toBe(false);
    vi.stubGlobal("location", { search: "?standalone=1", hash: "#standalone" }); expect(isStandalone()).toBe(false);
  });
  it("knows iPhones and iPads", () => {
    as({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)" }); expect(isIOS()).toBe(true);
    as({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)", maxTouchPoints: 5 }); expect(isIOS()).toBe(true);
    as({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)", maxTouchPoints: 0 }); expect(isIOS()).toBe(false);
  });
  it("reports the browser's answer about keeping data", async () => {
    as({ storage: { persisted: async () => false, persist: async () => false } }); expect(await requestPersist()).toBe(false);
    as({ storage: { persisted: async () => true, persist: async () => { throw new Error(); } } }); expect(await requestPersist()).toBe(true);
    as({}); expect(await requestPersist()).toBeNull();
  });
});
