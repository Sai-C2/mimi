/** True only when Mimi was opened from the Home Screen. Everything else is a browser tab, where studying is blocked. */
export function isStandalone(): boolean {
  return (navigator as { standalone?: boolean }).standalone === true || matchMedia("(display-mode: standalone)").matches;
}

export function isIOS(): boolean {
  // iPadOS reports itself as a Mac, but no Mac has a touch screen.
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

/** Asks the browser to keep our data. true or false is its answer, null means it cannot be asked. It is a request, not a guarantee. */
export async function requestPersist(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persist) return null;
    return (await navigator.storage.persisted?.()) || (await navigator.storage.persist());
  } catch { return null; }
}
