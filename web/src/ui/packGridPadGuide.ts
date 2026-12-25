import type { Platform } from "../input/platform";

/**
 * How to move and select in the backpack grid on a television.
 * The menu controller walks the pockets with the left stick or the D-pad,
 * and landing on one clicks it, which selects it. A on a pocket that is
 * already selected steps to its action; the bar along the bottom already
 * says that. Phone and computer already have a pointer and the arrow keys.
 * Empty when this device is not being played with a controller.
 */
export function packGridPadGuide(where: Platform | null): string {
  if (where !== "xbox") return "";
  return "The left stick or D-pad moves between items. Landing on one selects it.";
}
