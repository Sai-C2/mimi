/**
 * Bundles src/sw/sw.ts to <dist>/sw.js with the path, size and sha256 of every file in <dist>.
 * Run it last: any later change to a file makes that file fail its check on the phone.
 * Usage: tsx tools/build/service-worker.ts [dist]
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "vite";
import type { SiteBuild, SiteFile } from "../../src/sw/protocol.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
/** Read by the host or by developers, never by the app. */
const skip = (path: string) => path === "sw.js" || path.endsWith(".map") || path.split("/").some((p) => p.startsWith(".")) || ["_headers", "_redirects", "CNAME"].includes(path);

export async function buildServiceWorker(dist: string): Promise<SiteBuild> {
  if (!existsSync(join(dist, "index.html"))) throw new Error(`${dist} has no index.html. Run the site build first.`);
  rmSync(join(dist, "sw.js"), { force: true });
  const files: SiteFile[] = readdirSync(dist, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    .map((f) => relative(dist, join(f.parentPath, f.name)).split(sep).join("/")).filter((p) => !skip(p)).sort()
    .map((p) => { const b = readFileSync(join(dist, p)); return [p, createHash("sha256").update(b).digest("hex"), b.length]; });

  const out = await build({
    configFile: false, envDir: false, logLevel: "warn", root, publicDir: false,
    build: { write: false, target: "es2022", lib: { entry: join(root, "src/sw/sw.ts"), formats: ["iife"], name: "mimiSw" } },
  });
  const chunk = [out].flat().flatMap((o) => ("output" in o ? o.output : [])).find((o) => o.type === "chunk");
  if (!chunk) throw new Error("The service worker did not build.");
  // The worker's own code counts, so a fix to it also gets a cache of its own.
  const version = createHash("sha256").update(JSON.stringify(files)).update(chunk.code).digest("hex").slice(0, 12);
  const site: SiteBuild = { version, files };
  writeFileSync(join(dist, "sw.js"), `self.__MIMI_BUILD__=${JSON.stringify(site)};\n${chunk.code}`);
  return site;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dist = resolve(process.argv[2] ?? join(root, "dist")), { version, files } = await buildServiceWorker(dist);
  console.log(`sw.js: version ${version}, ${files.length} files, ${(files.reduce((n, f) => n + f[2], 0) / 1e6).toFixed(1)} MB offline`);
}
