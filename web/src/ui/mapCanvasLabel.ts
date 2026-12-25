/** Hover text and accessible name for the survey chart canvas.
 *  The painting is visual; this says the land and every mark on it.
 *  The same string is the title, so a pointer shows the name. */
export function mapCanvasLabel(name: string, notes: readonly string[]): string {
  return `Map of ${name}. You are marked with an arrow. ${notes.join(". ")}`;
}

/** Hover text and accessible name for one cave's tier and danger marks.
 *  The tier word and the diamonds are visual; this says the danger out of 5.
 *  The same string is the title, so a pointer shows the name. */
export function caveTierLabel(tierName: string, skulls: number): string {
  return `${tierName}, danger ${skulls} of 5`;
}
