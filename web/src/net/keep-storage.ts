/**
 * Asks the browser not to clear this site's data when space runs short. The player key (local storage) and the
 * single-player save (IndexedDB) exist only on the device, and a console or a WebView2 shell has little room.
 * Edge, Chrome and WebView2 decide without asking the player; Firefox would show a prompt, so it is left alone.
 */
export function keepStorage(nav: { userAgent: string; storage?: { persist?: () => Promise<boolean> } } = navigator) {
  if (/Firefox\//.test(nav.userAgent)) return;
  void nav.storage?.persist?.().catch(() => {});
}
