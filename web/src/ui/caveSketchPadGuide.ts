import type { Platform } from "../input/platform";

/**
 * One television line for a cave sketch.
 * The sketch is a drawing and its caption on the map. It is not a control:
 * the menu cannot focus it, A does not open it, and it has no Close.
 * B and Menu close the map around it, and the right stick scrolls that page.
 * Those are the map's controls, so this line does not borrow them.
 * Empty off Xbox, or when a controller is not what the player is using.
 */
export const CAVE_SKETCH_PAD_GUIDE = "No button reads or closes this sketch. It closes with the map.";

export function caveSketchPadGuide(platform: Platform | null, pad: boolean): string {
  if (platform !== "xbox" || pad !== true) return "";
  return CAVE_SKETCH_PAD_GUIDE;
}
