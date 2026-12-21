/**
 * Visible HUD helper – fence health label, wire-ready.
 * Returns a human-readable string for the current fence health percentage.
 */

/**
 * Produce a visible fence-health label from a raw percent value.
 * The value is clamped to 0..100 and floored to an integer.
 * A value of 0 (or below) yields "Fence broken"; otherwise "Fence N%".
 */
export function fenceHealthLabel(percent: number): string {
    const clamped = Math.max(0, Math.min(100, percent));
    const floored = Math.floor(clamped);

    if (floored <= 0) {
        return "Fence broken";
    }

    return `Fence ${floored}%`;
}
