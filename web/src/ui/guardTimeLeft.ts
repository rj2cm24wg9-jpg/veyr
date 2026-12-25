import { guardFillMeter } from "./guardFill.ts";

/**
 * Visible remainder for a strike or dodge bar.
 * A parry count and a riposte count already sit in the note. Those two bars
 * are only a width, so this prints the same whole percent the meter uses.
 * Empty when the line is not a countdown, and the note stays the only reading.
 */
export function guardTimeLeft(tone: string, fill: number): string {
  const meter = guardFillMeter(tone, fill);
  if (!meter) return "";
  return `${meter.now}% left`;
}
