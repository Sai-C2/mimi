type Lock = { released: boolean; release(): Promise<void>; addEventListener?(type: "release", fn: () => void): void };
type WakeLock = { request(type: "screen"): Promise<Lock> };

/**
 * Keeps the screen on until the returned function is called. Listening needs no touches, so iPhone would dim and lock halfway.
 * The phone drops the lock whenever the page is hidden, so it is asked for again when the page comes back.
 * Older iPhones have no lock, and low power mode refuses it. Studying works the same without one.
 */
export function keepScreenOn(): () => void {
  const api = (navigator as unknown as { wakeLock?: WakeLock }).wakeLock;
  if (!api) return () => {};
  let wanted = true, asking = false, lock: Lock | null = null;
  const drop = (l: Lock) => { l.release().catch(() => {}); };
  const ask = async () => {
    if (!wanted || asking || (lock && !lock.released) || document.visibilityState !== "visible") return;
    asking = true;
    try {
      const l = await api.request("screen");
      if (wanted) lock = l; else drop(l);
    } catch { /* The screen dims as usual. */ } finally { asking = false; }
  };
  const back = () => void ask();
  document.addEventListener("visibilitychange", back);
  void ask();
  return () => {
    wanted = false;
    document.removeEventListener("visibilitychange", back);
    if (lock) drop(lock);
    lock = null;
  };
}
