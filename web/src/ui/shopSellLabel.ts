/** Hover and spoken name for a shop Sell or All button.
 *  The row still prints the unit price. One names a single sale;
 *  more than one names the stack and the total already formatted.
 *  Rows are only things the keeper will buy, so the buttons are not
 *  disabled. A reason, when one is passed, is still said. */
export function shopSellLabel(
  item: { name: string; count: number; reason?: string },
  priceLabel: string,
): string {
  const label = item.count > 1
    ? `Sell all ${item.count} ${item.name} for ${priceLabel}`
    : `Sell one ${item.name} for ${priceLabel}`;
  const why = item.reason?.trim();
  return why ? `${label}, ${why}` : label;
}
