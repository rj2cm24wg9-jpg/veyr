/** Accessible name and tooltip for the minimap button.
 *  The place and the clock drawn on it are aria-hidden, so both are said here.
 *  An empty place is left out. */
export function minimapButtonLabel(place: string, clock: string): string {
  return `Minimap${place ? `, ${place}` : ""}, ${clock}. Open the map`;
}
