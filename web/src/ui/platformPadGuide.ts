import type { Platform } from "../input/platform";

/**
 * How to confirm on the first-visit platform picker.
 * Xbox mode's own button hints start only after a platform is chosen, and
 * this picker is that choice, so they are not on screen yet. Phone and
 * computer suggestions already have a pointer, and the cards already say
 * what each way of playing is.
 * Empty when this device is not being played with a controller.
 */
export function platformPadGuide(best: Platform): string {
  if (best !== "xbox") return "";
  return "Press A to choose the highlighted one. The left stick or D-pad moves.";
}
