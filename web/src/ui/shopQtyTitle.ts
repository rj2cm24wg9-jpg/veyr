/**
 * Hover title for a shop quantity control.
 * The shop has no +/- stepper. Buy, Sell and All are the controls, and
 * none of them had a title. `have` is the count this button changes:
 * how many of the item you carry before a buy, or this stack before a sell.
 * Sell-all clears that stack. A count that is not a finite number counts as none.
 */
export function shopQtyTitle(item: string, step: "buy" | "sell" | "all", have: number): string {
  const n = Number.isFinite(have) ? Math.max(0, Math.trunc(have)) : 0;
  if (step === "buy") return `Buy one ${item}, you will have ${n + 1}`;
  if (step === "sell") return `Sell one ${item}, you will have ${Math.max(0, n - 1)}`;
  return `Sell all ${item}, you will have 0`;
}
