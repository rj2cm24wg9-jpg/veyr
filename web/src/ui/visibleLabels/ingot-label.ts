/**
 * Visible HUD helper — wire-ready.
 * Formats an ingot count into a human-readable label.
 */

/**
 * Return a display label for the given ingot count (floored).
 */
export function ingotLabel(count: number): string {
    const n = Math.floor(count);

    if (n <= 0) {
        return "No ingots";
    }

    if (n === 1) {
        return "1 ingot";
    }

    return `${n} ingots`;
}
