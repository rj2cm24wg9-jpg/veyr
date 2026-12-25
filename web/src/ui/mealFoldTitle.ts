/** Tooltip and accessible name for the phone fold: the meal, then whether a tap hides or shows the details. */
export function mealFoldTitle(title: string, open: boolean): string {
  return `${title}. ${open ? "Hide" : "Show"} the details`;
}
