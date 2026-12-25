/**
 * Tooltip for a cave sketch drawing. The drawing is already named with
 * this alt text; the title is those same words so a pointer shows them.
 * A blank alt has nothing to hover, so it is left untitled.
 */
export function caveSketchTitle(alt: string): string | undefined {
  if (alt.trim() === "") return undefined;
  return alt;
}
