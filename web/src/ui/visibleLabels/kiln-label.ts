/**
 * kiln-label – visible HUD helper, wire-ready.
 *
 * Formats a kiln temperature reading for on-screen display.
 */

/**
 * Return a human-readable kiln label.
 * @param celsius - current kiln temperature in degrees Celsius.
 * @returns "Kiln cold" when at or below zero, otherwise "Kiln NC".
 */
export function kilnLabel(celsius: number): string {
    if (celsius <= 0) {
        return "Kiln cold";
    }
    return `Kiln ${Math.floor(celsius)}C`;
}
