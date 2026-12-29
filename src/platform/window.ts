/** A restore replaces everything. It holds this lock, and a window that opens waits for it before it reads or writes. */
export const alone = <T>(work: () => Promise<T>): Promise<T> => (typeof navigator !== "undefined" && navigator.locks ? navigator.locks.request("mimi-restore", work) as Promise<T> : work());
let turn = 0;
/**
 * Only one window of Mimi may write. The window that opens last takes over, and `lost` tells the one before it to stop.
 * So two windows can never answer the same test, and a restore can never run beside an answer. Resolves once this window has the lock.
 */
export function takeOver(lost: () => void): Promise<void> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (!locks) return Promise.resolve(); // before iOS 15.4: the joined writes in db.ts are the only protection
  const mine = ++turn;
  return new Promise((ready) => {
    /** The lock went to a later request while this one still waited for a restore. Then this start is over. */
    let gone = false;
    const go = () => { if (!gone) ready(); };
    // Asking again in the same window takes the lock from this window's own first request, which is no other window.
    locks.request("mimi-window", { steal: true }, () => { void alone(async () => {}).then(go, go); return new Promise<void>(() => {}); }).catch((e: unknown) => {
      if (e instanceof DOMException && e.name === "AbortError") { gone = true; if (mine === turn) lost(); } else { console.error("The window lock failed", e); ready(); }
    });
  });
}
