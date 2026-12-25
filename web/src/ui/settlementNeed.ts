/** Mark before a met next-tier need. The is-met colour is not the only signal. */
export const SETTLEMENT_NEED_MARK = "✓";

/**
 * Have printed in the fraction. A surplus still reads as the requirement
 * (12 held against 10 shows 10/10), which is the count "met" uses.
 */
export function settlementNeedShown(have: number, need: number): number {
  return Math.min(have, need);
}

/** True when that capped count reaches the requirement. */
export function settlementNeedMet(have: number, need: number): boolean {
  return settlementNeedShown(have, need) >= need;
}

/**
 * Visible text for one need: "Beds 3/4", or "✓ Beds 4/4" once the capped
 * count is met. Unmet text stays plain — no mark.
 */
export function settlementNeedText(label: string, have: number, need: number): string {
  const text = `${label} ${settlementNeedShown(have, need)}/${need}`;
  return settlementNeedMet(have, need) ? `${SETTLEMENT_NEED_MARK} ${text}` : text;
}
