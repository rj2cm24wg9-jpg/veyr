/** Controller line for homestead storage. A and B are pad menu buttons 0 and 1. */
export const HOMESTEAD_PAD_GUIDE = "A to confirm a choice. B to close.";

/**
 * Visible words when a controller is running the chest, barrel or strongbox.
 * Those screens are pad menus: A confirms the highlighted item, B closes.
 * A keyboard or touch player gets no line, so their panel stays as it was.
 * Build mode is a different set of buttons (A places, B leaves) and does not use this.
 */
export function homesteadPadGuide(pad: boolean): string {
  return pad ? HOMESTEAD_PAD_GUIDE : "";
}
