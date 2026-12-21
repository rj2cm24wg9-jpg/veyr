/**
 * Visible HUD helper for armour display, wire-ready.
 * Formats an armour value and its damage reduction percentage
 * for use as a visible label in the game UI.
 */

/**
 * Build a human-readable armour label with reduction percentage.
 * The raw armour value is clamped to a minimum of 0 and floored.
 * Reduction is calculated as armour / (armour + 100) * 100, rounded.
 */
export function armourLabel(armour: number): string {
    const clamped = Math.floor(Math.max(0, armour));
    const reduction = clamped === 0 ? 0 : Math.round((clamped / (clamped + 100)) * 100);
    return `Armour ${clamped} (${reduction}% reduction)`;
}
