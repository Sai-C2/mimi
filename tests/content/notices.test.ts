import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { loadRefs } from "../../tools/content/refs-load.ts";

const read = (file: string) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const notices = read("public/notices.txt"), { dependencies } = JSON.parse(read("package.json")) as { dependencies: Record<string, string> };

it("ships the licence text of every package in the app, word for word", () => {
  for (const name of ["preact", "ts-fsrs", "idb"]) {
    expect(Object.keys(dependencies)).toContain(name);
    expect(notices, name).toContain(read(`node_modules/${name}/LICENSE`).trim());
    expect(notices, name).toMatch(new RegExp(`^${name} ${(JSON.parse(read(`node_modules/${name}/package.json`)) as { version: string }).version}$`, "mi"));
  }
});
it("ships the notices of pictures, voices and data", () => {
  for (const line of ["Copyright (c) Microsoft Corporation.", "Copyright (c) 2026 Aratako", "Copyright (c) 2020 Jamie Sinclair", "UNICODE LICENSE V3", "https://www.edrdg.org/edrdg/licence.html"]) expect(notices).toContain(line);
});
it("names one licence for both EDRDG files", () => {
  const { jmdict, kanjidic } = loadRefs().meta;
  expect(jmdict.licence).toMatch(/^CC BY-SA 4\.0\./);
  expect(kanjidic.licence).toBe(jmdict.licence);
});
