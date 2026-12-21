/**
 * Visible HUD helper, wire-ready.
 * Formats a poison status label for on-screen display.
 */

/**
 * Build a visible poison label from the remaining duration in seconds.
 * The value is floored to a whole number. Durations below 1 yield an
 * empty string, otherwise the format is "Poisoned (Ns)".
 */
export function poisonLabel(seconds: number): string {
    const floored = Math.floor(seconds);

    if (floored < 1) {
        return "";
    }

    return `Poisoned (${floored}s)`;
}
