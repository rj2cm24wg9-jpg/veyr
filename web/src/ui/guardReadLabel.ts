/**
 * Tooltip for one guard status plaque. The plaque shows a title and a note,
 * or a count alone. The title is those words, in that order. An empty part
 * is left out, so a line with no note stays the title.
 */
export function guardReadLabel(title: string, note = ""): string {
  if (title && note) return `${title} ${note}`;
  return title || note;
}
