/** Free share at or under which a capacity readout is nearly full. Full (count >= limit) wins. */
export const CAPACITY_NEAR_FRACTION = 0.1;

export type CapacityState = "full" | "near" | "normal";

/**
 * Header count/limit fill for builder pieces and chest slots.
 * Full once the count reaches the limit, including over the limit.
 * Nearly full when a positive limit has at most 10% free.
 * A non-positive limit is never nearly full.
 */
export function capacityState(count: number, limit: number): CapacityState {
  if (count >= limit) return "full";
  if (limit > 0 && limit - count <= limit * CAPACITY_NEAR_FRACTION) return "near";
  return "normal";
}

/** Visible suffix. Normal is empty so the count/limit text is unchanged. */
export function capacitySuffix(state: CapacityState): string {
  if (state === "full") return " · full";
  if (state === "near") return " · nearly full";
  return "";
}

/**
 * Accessible name for the readout.
 * capacityLabel already ends with ", full" when the count has reached the limit,
 * so the visible " · full" suffix is not appended again. Nearly full is only
 * on the suffix, so that suffix is appended. Normal adds nothing.
 */
export function capacityAnnounced(base: string, state: CapacityState): string {
  if (state === "full") return base;
  return `${base}${capacitySuffix(state)}`;
}
