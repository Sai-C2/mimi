/** npm run e2e [name …]. Runs every script in this folder, or the named ones. Each also runs alone: npx tsx tests/e2e/run.ts session-a */
import { readdirSync } from "node:fs";

const dir = new URL("./", import.meta.url);
const names = readdirSync(dir).filter((f) => f.endsWith(".e2e.ts")).map((f) => f.replace(".e2e.ts", "")).sort();
const wanted = process.argv.slice(2);
const unknown = wanted.filter((w) => !names.includes(w));
if (unknown.length) { console.error(`Unknown: ${unknown.join(", ")}. Available: ${names.join(", ")}`); process.exit(2); }

const queue = (wanted.length ? wanted : names).slice(), failed: string[] = [], t0 = Date.now();
async function worker() {
  for (let name = queue.shift(); name; name = queue.shift()) {
    const t = Date.now();
    try {
      await ((await import(new URL(`${name}.e2e.ts`, dir).href)) as { default(): Promise<void> }).default();
      console.log(`✓ ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
    } catch (e) { failed.push(name); console.error(`✗ ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)\n${e instanceof Error ? e.stack : e}`); }
  }
}
await Promise.all([worker(), worker()]);
console.log(failed.length ? `\nFailed: ${failed.join(", ")}` : `\nAll passed`, `in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(failed.length ? 1 : 0);
