import { describe, expect, it } from "vitest";
import { ranged } from "../../src/sw/range.ts";

const ask = async (range?: string) => {
  const r = await ranged(new Request("https://mimi.test/a.mp3", { headers: range ? { Range: range } : {} }), new Response("0123456789", { headers: { "Content-Type": "audio/mpeg" } }));
  return [r.status, r.headers.get("content-range"), await r.text()];
};
describe("range requests", () => {
  it("answers each form", async () => {
    expect(await ask("bytes=0-1")).toEqual([206, "bytes 0-1/10", "01"]);
    expect(await ask("bytes=7-")).toEqual([206, "bytes 7-9/10", "789"]);
    expect(await ask("bytes=-3")).toEqual([206, "bytes 7-9/10", "789"]);
    expect(await ask("bytes=8-99")).toEqual([206, "bytes 8-9/10", "89"]);
    expect(await ask("bytes=10-")).toEqual([416, "bytes */10", ""]);
  });
  it("sends the whole file when there is no usable range", async () => {
    for (const r of [undefined, "bytes=-", "bytes=0-1,4-5", "lines=1-2"]) expect(await ask(r)).toEqual([200, null, "0123456789"]);
  });
});
