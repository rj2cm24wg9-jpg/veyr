/** Named part of the day. Same cuts as the world list and the night hour (20:30–05:30). */
export type DayPart = "Night" | "Dawn" | "Day" | "Dusk";

/**
 * The part of the day for an hour.
 * A non-finite hour is midnight, which is night. Hours outside 0–24 wrap the same way the clock does.
 */
export function dayPart(hour: number): DayPart {
  const safe = Number.isFinite(hour) ? hour : 0;
  const h = ((safe % 24) + 24) % 24;
  if (h >= 20.5 || h < 5.5) return "Night";
  if (h < 7.5) return "Dawn";
  if (h < 17.5) return "Day";
  return "Dusk";
}

/**
 * Visible world-clock line.
 * The minimap prints hours and minutes only. The world list already names the part of the day for that same hour, and this adds it.
 * A blank time leaves just the part, so the line is never an empty clock.
 */
export function clockPhase(time: string, hour: number): string {
  const part = dayPart(hour);
  const clock = time.trim();
  return clock ? `${clock} · ${part}` : part;
}
