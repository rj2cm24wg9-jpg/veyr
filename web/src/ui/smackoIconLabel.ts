/**
 * Smacko's drawing is paint for a slot that already names the weapon
 * (bag button, hotbar slot, reward card). It is not a separate control,
 * so it gets no accessible name and stays out of the tab order.
 */
export function smackoIconDecor(): { ariaHidden: "true"; focusable: "false" } {
  return { ariaHidden: "true", focusable: "false" };
}
