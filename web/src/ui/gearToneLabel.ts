/** The comparison arrow is aria-hidden and the colour is only visual, so the name says the verdict in words. */
const VERDICT = {
  up: "Better than held",
  down: "Worse than held",
  same: "Same as held",
} as const;

/**
 * Accessible name and tooltip for one gear comparison line.
 * The verdict comes first, then the line's text, and the tier when the line shows one.
 */
export function gearToneLabel(tone: keyof typeof VERDICT, text: string, tier?: number): string {
  const line = tier === undefined ? text : `Tier ${tier} · ${text}`;
  return `${VERDICT[tone]}: ${line}`;
}
