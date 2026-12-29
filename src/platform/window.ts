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
    // Asking again in the same window takes the lock from this window's own first request, which is no other window.
    locks.request("mimi-window", { steal: true }, () => { ready(); return new Promise<void>(() => {}); }).catch((e: unknown) => {
      if (e instanceof DOMException && e.name === "AbortError") { if (mine === turn) lost(); } else { console.error("The window lock failed", e); ready(); }
    });
  });
}
