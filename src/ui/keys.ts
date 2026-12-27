import { useEffect, useState } from "preact/hooks";

/** Which keyboard types Japanese: Mimi's own, or the phone's. Kept in the settings; the app passes the stored choice in and gets changes back. */
let own = true, save: (own: boolean) => void = () => {};
const subs = new Set<(own: boolean) => void>();
export const ownKeys = {
  get: () => own,
  /** The stored choice. */ load(v: boolean, store: (own: boolean) => void) { save = store; if (v !== own) { own = v; subs.forEach((f) => f(v)); } },
  set(v: boolean) { if (v === own) return; own = v; subs.forEach((f) => f(v)); save(v); },
};
export function useOwnKeys(): boolean {
  const [v, set] = useState(own);
  useEffect(() => { set(own); subs.add(set); return () => void subs.delete(set); }, []);
  return v;
}
