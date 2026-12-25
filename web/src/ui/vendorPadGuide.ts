/**
 * Controller line for a vendor's stall.
 *
 * The stall is a pad menu. The left stick or the D-pad moves the highlight.
 * A presses it: a Buy button buys, a Sell or All button sells that stack.
 * LB and RB cycle the Buy and Sell tabs, and only when the vendor buys,
 * so a stall with nothing to sell to does not name a switch that is not there.
 * B presses Close. Rebinding play actions does not move these menu buttons.
 * Empty when the player is not on a controller, so keyboard and touch stay as they were.
 */
export function vendorPadGuide(pad: boolean, buys: boolean): string {
  if (pad !== true) return "";
  const deal = buys === true
    ? "A buys or sells what is highlighted. LB and RB switch buy and sell."
    : "A buys what is highlighted.";
  return `Left stick or D-pad moves. ${deal} B closes.`;
}
