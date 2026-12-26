/** Loads the committed excerpts. */
import { readFileSync } from "node:fs";
import type { Meta, Refs } from "./refs-types.ts";

const read = (name: string) => JSON.parse(readFileSync(new URL(`../../content/reference/${name}.json`, import.meta.url), "utf8")) as { meta: Meta & { asked?: string[] }; data: unknown };
export function loadRefs(): { refs: Refs; meta: Record<"jmdict" | "kanjidic" | "cedict" | "unihan" | "n5", Meta> } {
  const jm = read("jmdict"), kd = read("kanjidic2"), cd = read("cedict"), uh = read("unihan"), n5 = read("n5");
  return {
    refs: { jmdict: jm.data as Refs["jmdict"], kanjidic: kd.data as Refs["kanjidic"], cedict: cd.data as Refs["cedict"], cedictAsked: cd.meta.asked!, unihan: uh.data as Refs["unihan"], n5: n5.data as Refs["n5"] },
    meta: { jmdict: jm.meta, kanjidic: kd.meta, cedict: cd.meta, unihan: uh.meta, n5: n5.meta },
  };
}
