/**
 * Visible HUD helper – attack speed label, wire-ready.
 *
 * Formats a per-second attack rate into a human-readable
 * string suitable for display in the heads-up display.
 */

export function attackSpeedLabel(perSecond: number): string {
    if (perSecond <= 0) {
        return "Cannot attack";
    }

    return `Attack speed ${perSecond}/s`;
}
