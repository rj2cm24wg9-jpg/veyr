/** Visible HUD helper – party frame label, wire-ready. */

/**
 * Build a visible label for a party member's health bar.
 *
 * @param name   - Character name.
 * @param current - Current hit points.
 * @param max     - Maximum hit points.
 * @returns Formatted label such as `"Bram — 50%"`, `"Bram — Down"`,
 *          or an empty string when the name is empty.
 */
export function partyMemberLabel(
  name: string,
  current: number,
  max: number,
): string {
  if (name === "") return "";

  if (current <= 0) return `${name} \u2014 Down`;

  const pct = Math.round(Math.min(current / max, 1) * 100);
  return `${name} \u2014 ${pct}%`;
}
