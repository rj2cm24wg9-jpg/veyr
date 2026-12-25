/** Hover and spoken name for a shop Buy button. The row still prints the price.
 *  A grey button says whether the crowns are short. If the purse can pay and
 *  the name has not already said the counter is empty, it says sold out. */
export function shopBuyLabel(
  item: { name: string; price: number; ok: boolean },
  crowns: number,
  priceLabel: string,
): string {
  const label = `Buy ${item.name} for ${priceLabel}`;
  if (item.ok) return label;
  if (item.price > crowns) return `${label}, not enough crowns`;
  // Corrin's row already writes "sold out" into the name (a non-breaking space).
  if (/sold[\s\u00a0]out/i.test(item.name)) return label;
  return `${label}, sold out`;
}
