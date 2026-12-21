/**
 * Visible HUD helper for fish count labels, wire-ready.
 * Formats a floored fish count into a human-readable string.
 */

/**
 * Return a display label for the given fish count.
 * The count is floored to an integer before formatting.
 */
export function fishLabel(count: number): string {
    const n = Math.floor(count);

    if (n <= 0) {
        return "No fish";
    }

    return `${n} fish`;
}
