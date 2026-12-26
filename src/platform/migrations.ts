import { SCHEMA_VERSION } from "../types.ts";

/** Everything stored about the learner, before we know which schema it follows. */
export type RawProgress = { [store: string]: unknown };
/** Moves progress from schema `n` to `n + 1`. Pure and synchronous: it runs inside one database transaction. */
export type Migration = (old: RawProgress) => RawProgress;

/**
 * Keyed by the version a step starts from. Schema 1 is the first released one, so there are none yet.
 * When SCHEMA_VERSION goes up, add the step here. The database and older backup files both use it.
 */
export const MIGRATIONS: Record<number, Migration> = {};

export type SchemaOptions = { version?: number; migrations?: Record<number, Migration> };

export function migrate(raw: RawProgress, from: number, { version = SCHEMA_VERSION, migrations = MIGRATIONS }: SchemaOptions = {}): RawProgress {
  let out = raw;
  for (let v = from; v < version; v++) {
    const step = migrations[v];
    if (!step) throw new Error(`There is no migration from schema ${v} to ${v + 1}.`);
    out = step(out);
  }
  return out;
}
