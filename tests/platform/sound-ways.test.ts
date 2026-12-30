import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { WAYS } from "../../src/platform/sound-ways.ts";

it("has twelve numbered sounds that exist, every way of playing, and one that is broken on purpose", () => {
  const items = JSON.parse(readFileSync("public/audio-manifest.json", "utf8")).items;
  expect(WAYS.map(([, id]) => id).filter((id) => !items[id])).toEqual([]);
  const count = (way: string) => WAYS.filter(([w]) => w === way).length;
  expect([count("now") + count("first"), count("before"), count("awake"), count("long"), count("file"), count("broken"), WAYS.length]).toEqual([3, 3, 2, 2, 1, 1, 12]);
});
