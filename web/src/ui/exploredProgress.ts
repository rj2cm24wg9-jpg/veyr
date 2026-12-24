/** Survey-chart progress. The bar speaks a whole percent from 0 to 100.
 * A value past either end sits on that end. Anything that is not a
 * finite number reads as 0. */
export function exploredProgress(explored: number): { now: number; text: string } {
  const rounded = Number.isFinite(explored) ? Math.round(explored) : 0;
  const now = Math.min(100, Math.max(0, rounded));
  return { now, text: `${now} percent explored` };
}

/** Accessible name for a cave the player has not entered: its name, its
 * land, and that state. An entered cave returns nothing, so the row is
 * read from its contents. */
export function unseenCaveLabel(name: string, land: string, entered: boolean): string | undefined {
  if (entered) return undefined;
  return `${name}, ${land}, not yet entered`;
}
