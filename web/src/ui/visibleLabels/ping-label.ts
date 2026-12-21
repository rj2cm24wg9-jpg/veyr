/**
 * Visible HUD helper for ping display, wire-ready.
 * Formats a ping value in milliseconds with a quality label.
 */

function qualityTier(ms: number): string {
  if (ms < 60) return "good";
  if (ms < 150) return "fair";
  return "poor";
}

export function pingLabel(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const tier = qualityTier(clamped);
  return `${clamped} ms (${tier})`;
}
