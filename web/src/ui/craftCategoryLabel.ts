import { countLabel } from "./countLabel.ts";

/**
 * Hover title and accessible name for a crafting category tab.
 * The tab shows the category and a bare count. This names the
 * category, how many recipes it holds, and whether it is selected.
 */
export function craftCategoryLabel(label: string, count: number, selected: boolean): string {
  const state = selected ? "selected" : "not selected";
  return `${label}, ${countLabel(count, "recipe")}, ${state}`;
}
