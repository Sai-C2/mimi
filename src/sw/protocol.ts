/** Written into dist/sw.js by tools/build/service-worker.ts. `path` is relative to the site root. */
export type SiteFile = [path: string, sha256: string, bytes: number];
export type SiteBuild = { version: string; files: SiteFile[] };

export type Problem = "network" | "corrupt" | "space";
/** Sent by the worker, as an answer and while it fills the cache. Counts are files that are in the cache and verified or present. */
export type SwStatus = {
  mimi: "status"; version: string; done: number; total: number; bytesDone: number; bytesTotal: number;
  /** install = first download, update = a newer version beside a working one, repair = files went missing. */
  task: "install" | "update" | "repair" | null; problem: Problem | null;
};
/** `retry` needs no answer: it breaks off transfers that hang, so they start again at once. */
export type SwRequest = { mimi: "status" } | { mimi: "repair" } | { mimi: "retry" };
