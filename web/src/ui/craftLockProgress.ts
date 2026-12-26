/** Accessible fill for a locked recipe's level bar. `part` is progress toward unlock, 0..1. */

export type CraftLockProgress = {
  /** Fill clamped to the closed unit interval. Non-finite input is empty. */
  fraction: number;
  /** Rounded percent, 0..100, for the bar width and aria-valuenow. */
  percent: number;
  /** The visible lock line, then the percent toward unlock. */
  label: string;
};

/** Clamp a level-lock fill to 0..1. Anything that is not a finite number is empty. */
export function craftLockFraction(part: number): number {
  if (!Number.isFinite(part)) return 0;
  if (part < 0) return 0;
  if (part > 1) return 1;
  return part;
}

/** Rounded percent of a level-lock fill, after the fill is clamped. */
export function craftLockPercent(part: number): number {
  return Math.round(craftLockFraction(part) * 100);
}

/** Spoken name: the same lock line the eye reads, then how far toward unlock. */
export function craftLockLabel(bar: string, part: number): string {
  return `${bar}, ${craftLockPercent(part)}% toward unlock`;
}

/** One compute so the width, the value, and the name cannot drift. */
export function craftLockProgress(part: number, bar: string): CraftLockProgress {
  return {
    fraction: craftLockFraction(part),
    percent: craftLockPercent(part),
    label: craftLockLabel(bar, part),
  };
}
