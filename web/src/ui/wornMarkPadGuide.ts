import type { Platform } from "../input/platform";

/**
 * What a controller does with the worn mark on the vitals.
 * The mark is a status readout. No pad action, menu stop, or button
 * reads it or changes the trinket. Opening Equipment is a different screen.
 * Empty unless the television layout is on.
 */
export function wornMarkPadGuide(where: Platform | null): string {
  if (where !== "xbox") return "";
  return "No controller button changes the worn mark.";
}
