/** Hover title for a design-sheet tab. The button already shows its name.
 *  The open tab is only an "on" class, so the title says selected when that
 *  state is known. An unselected tab is named and nothing more. */
export function sheetTabLabel(name: string, selected = false): string {
  const tab = name.trim();
  if (!selected) return tab;
  return tab ? `${tab}, selected` : "selected";
}
