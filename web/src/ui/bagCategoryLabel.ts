import { countLabel } from "./countLabel.ts";

/** Hover name for a backpack category filter. The button draws the
 *  category and a bare count, so the title says which category and
 *  how many items it holds. */
export function bagCategoryLabel(label: string, count: number): string {
  return `${label}, ${countLabel(count, "item")}`;
}
