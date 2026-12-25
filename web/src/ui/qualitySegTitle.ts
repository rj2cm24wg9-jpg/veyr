/** Hover title for a graphics quality segment on the design sheet.
 *  The button already shows Low, Medium or High. The chosen level is only
 *  an "on" class, so the title names the level and whether it is selected. */
export function qualitySegTitle(level: string, selected: boolean): string {
  const name = level.trim();
  const state = selected ? "selected" : "not selected";
  return name ? `${name} quality, ${state}` : state;
}
