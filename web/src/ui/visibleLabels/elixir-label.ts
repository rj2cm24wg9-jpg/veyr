/**
 * Visible HUD helper, wire-ready.
 * Formats the remaining elixir duration for on-screen display.
 */

/**
 * Return a human-readable label for the active elixir timer.
 * If seconds is at or below zero the elixir is considered inactive.
 * Otherwise the value is ceiled to the next whole second.
 */
export function elixirLabel(seconds: number): string {
    if (seconds <= 0) {
        return "No elixir active";
    }
    return `Elixir ${Math.ceil(seconds)}s left`;
}
