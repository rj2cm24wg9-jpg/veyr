import { useLayoutEffect, useRef } from "react";

/** Focus a modal panel's primary button when it opens and hand focus
 * back to whatever opened it when it closes, so keyboard focus is not
 * dropped on the document body behind the HUD. The map did this
 * inline; every panel now shares it. Attach the returned ref to the
 * button that should take focus. The panel must mount on open and
 * unmount on close for the capture and restore to line up. */
export function usePanelFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const opener = document.activeElement;
    ref.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return ref;
}
