import { countLabel } from "./countLabel.ts";

/**
 * Hover title for a crafting category tab. The tab shows the category
 * name and a bare count. This names the category, how many recipes it
 * holds, and that it is the selected tab when it is.
 */
export function craftTabLabel(label: string, count: number, selected: boolean): string {
  const title = `${label}, ${countLabel(count, "recipe")}`;
  return selected ? `${title}, selected` : title;
}
