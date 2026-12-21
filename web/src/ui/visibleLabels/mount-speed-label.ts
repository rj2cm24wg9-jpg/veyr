/**
 * Visible HUD helper – mount speed label, wire-ready.
 *
 * Formats the current mount speed for on-screen display.
 */

/**
 * Return a human-readable mount-speed label.
 * Speeds at or below zero yield "Mount standing";
 * positive speeds are floored to the nearest integer.
 */
export function mountSpeedLabel(kmh: number): string {
    if (kmh <= 0) {
        return "Mount standing";
    }
    return `Mount ${Math.floor(kmh)} km/h`;
}
