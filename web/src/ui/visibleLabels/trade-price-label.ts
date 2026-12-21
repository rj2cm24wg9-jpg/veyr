/**
 * Visible HUD helper – wire-ready trade price label.
 */

/**
 * Return a human-readable price string for a trade.
 * Prices <= 0 are shown as "Free"; positive prices are floored to the
 * nearest integer and displayed as "N gold".
 */
export function tradePriceLabel(price: number): string {
  if (price <= 0) {
    return "Free";
  }
  return `${Math.floor(price)} gold`;
}
