/**
 * Visible HUD helper for respawn countdown display, wire-ready.
 */

/**
 * Return a human-readable respawn status string.
 * If seconds is at or below zero the respawn is ready;
 * otherwise ceil the remaining seconds into "Respawn in Ns".
 */
export function respawnLabel(seconds: number): string {
  if (seconds <= 0) {
    return "Respawn ready";
  }
  return `Respawn in ${Math.ceil(seconds)}s`;
}
