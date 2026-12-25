import type { Platform } from "../input/platform";

/**
 * Controller hint under a gear comparison.
 * The line is not a button. It is shown only for a weapon or a piece of
 * armour. In the backpack that makes Equip the primary detail action, so X
 * presses it and A on the highlighted piece moves onto it. A shop row passes
 * `shop` and has Buy instead, so nothing there equips.
 * Empty when this device is not being played with a controller.
 */
export function gearComparePadGuide(platform: Platform | null, shop: boolean): string {
  if (platform !== "xbox") return "";
  if (shop) return "This line only compares. No controller button equips it here.";
  return "Press X to equip. Press A on this piece to move to Equip.";
}
