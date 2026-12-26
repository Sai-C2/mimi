import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Course } from "../../src/types.ts";
import { knows } from "../../src/ui/Person.tsx";
import { EXTRA_PICTURES, pictureFile, WORD_PICTURES } from "../../src/ui/pictures.ts";

const at = (p: string) => new URL(`../../${p}`, import.meta.url), read = (p: string) => readFileSync(at(p), "utf8");
const course = JSON.parse(read("public/course.json")) as Course;
const sources = readdirSync(at("src"), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx")).map((f) => ({ f, text: read(`src/${f}`) }));

describe("pictures", () => {
  it("gives every word one picture of its own", () => {
    for (const e of course.entries) expect(WORD_PICTURES[e.id], e.written).toBeTruthy();
    expect(Object.keys(WORD_PICTURES)).toHaveLength(course.entries.length);
    expect(new Set(Object.values(WORD_PICTURES)).size).toBe(course.entries.length);
  });
  it("ships every picture that is named, small and without scripts, and no other", () => {
    const named = new Set([...Object.values(WORD_PICTURES), ...EXTRA_PICTURES]);
    for (const name of named) {
      expect(existsSync(at(`public/${pictureFile(name)}`)), name).toBe(true);
      expect(statSync(at(`public/${pictureFile(name)}`)).size, name).toBeLessThan(20_000);
      expect(read(`public/${pictureFile(name)}`), name).not.toMatch(/<script|<foreignObject|href=|on\w+=/i);
    }
    expect(readdirSync(at("public/p")).map((f) => f.replace(/\.svg$/, "")).sort()).toEqual([...named].sort());
    for (const { f, text } of sources) for (const [, name] of text.matchAll(/(?:<P n|<Picture name|pictureFile\()(?:=)?"([a-z-]+)"/g)) expect(named.has(name!), `${f}: ${name}`).toBe(true);
  });
  it("draws every person who speaks in a lesson", () => {
    for (const d of course.dialogues) for (const l of d.lines) expect(knows(d.speakers[l.speaker]!.name), `${d.id} ${l.speaker}`).toBe(true);
  });
});

describe("the tests of day 0 and day 15", () => {
  it("never say or show right and wrong with an effect, because that would change the second result", () => {
    for (const { f, text } of sources) if (f.includes("assessment")) expect(text, f).not.toMatch(/feedback\.answer|audio\.effect/);
  });
});
