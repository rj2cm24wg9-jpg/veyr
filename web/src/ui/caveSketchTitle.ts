/**
 * Hover text for a cave sketch drawing. The svg has no title attribute,
 * so this is the text of its title element, and it matches the alt text
 * the drawing is already named with. A blank alt is left untitled.
 */
export function caveSketchTitle(alt: string): string | undefined {
  if (alt.trim() === "") return undefined;
  return alt;
}
