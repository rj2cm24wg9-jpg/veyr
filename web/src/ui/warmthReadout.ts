/** What the camp rest card prints beside the flame. */

export type WarmthLine = {
  /** "Warming", "Warm through", or "Warmed". */
  name: string;
  /** The count in the same slot: a percent while the fire is still taking, otherwise how long the warmth holds. */
  figure: string;
};

/** Percent while you are still warming, in the card's 5% steps. */
export function warmthPercent(warm: number): string {
  return `${Math.round(warm * 20) * 5}%`;
}

/** Minutes and seconds the warmth still holds. `lastSeconds` is the full hold once you are warm through. */
export function warmthClock(warm: number, lastSeconds: number): string {
  const left = Math.ceil(warm * lastSeconds);
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

/**
 * Name and count for the camp rest card.
 * Cold and on your feet: nothing to show.
 * Sitting and not yet warm: a percent.
 * Warm through, and warmed after you stand: the same clock. Warm through used to leave that count blank.
 */
export function warmthReadout(warm: number, sitting: boolean, lastSeconds: number): WarmthLine | null {
  if (warm <= 0 && !sitting) return null;
  if (sitting && warm < 1) return { name: "Warming", figure: warmthPercent(warm) };
  const figure = warmthClock(warm, lastSeconds);
  return sitting ? { name: "Warm through", figure } : { name: "Warmed", figure };
}
