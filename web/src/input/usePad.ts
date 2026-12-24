import { useEffect, useSyncExternalStore } from "react";
import { inputMethod, onInputMethod } from "./pad";
import { applyPlatform, onPlatform, platform } from "./platform";

/** The controller is what the player is using now. */
export const usePad = () => useSyncExternalStore(onInputMethod, inputMethod) === "pad";
export const usePlatform = () => useSyncExternalStore(onPlatform, platform);

/** Keeps the television layout fitted as the window changes. */
export function usePlatformLayout() {
  useEffect(() => {
    const fit = () => applyPlatform();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
}
