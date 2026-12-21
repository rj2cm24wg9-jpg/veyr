/**
 * Visible HUD helper – quest objective progress label, wire-ready.
 */

/**
 * Build a human-readable quest-objective string such as "Gather ore (3/10)".
 * When the objective is complete a check-mark is appended.
 * `current` is clamped to `target` so it never exceeds the goal.
 * Returns an empty string when `text` is empty.
 */
export function questObjectiveLabel(
  text: string,
  current: number,
  target: number,
): string {
  if (text === "") return "";

  const clamped = Math.min(current, target);
  const complete = clamped >= target;

  return `${text} (${clamped}/${target})${complete ? " ✓" : ""}`;
}
