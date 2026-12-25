/**
 * Hover text for one cave-journal drawing.
 * The svg is already named by aria-label. A mouse tooltip reads the title
 * child, and that child uses these same words.
 */
export function sketchTitle(drawing: { alt: string }): string {
  return drawing.alt;
}
