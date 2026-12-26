import { useEffect, useSyncExternalStore } from "react";
import { inputMethod, onInputMethod } from "./pad";
import { applyPlatform, onPlatform, platform } from "./platform";

/** The controller is what the player is using now. */
export const usePad = () => useSyncExternalStore(onInputMethod, inputMethod) === "pad";
export const usePlatform = () => useSyncExternalStore(onPlatform, platform);

/** Keeps the television layout fitted as the window changes, and the browser's Back from leaving the page in play. */
export function usePlatformLayout(mode?: string) {
  useEffect(() => {
    const fit = () => applyPlatform();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  // on a console B can also be the browser's Back
  const away = usePlatform() === "xbox" && !!mode && !["loading", "title", "select", "create"].includes(mode);
  useEffect(() => {
    if (!away) return;
    const stay = () => { try { history.pushState({ veyrPlay: true }, ""); } catch { /* history unavailable */ } };
    stay();
    window.addEventListener("popstate", stay);
    return () => window.removeEventListener("popstate", stay);
  }, [away]);
}
