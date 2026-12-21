/**
 * Visible HUD helper for minimap zoom level display.
 * Produces a human-readable label clamped to the supported
 * zoom range, wire-ready for overlay rendering.
 */

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

/**
 * Return a formatted minimap zoom label with the value
 * clamped into the supported range [1, 4].
 */
export function minimapZoomLabel(zoom: number): string {
  const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  return `Map zoom ${clamped}x`;
}
